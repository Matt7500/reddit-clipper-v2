import express from 'express';
import os from 'os';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { exec, execSync } from 'child_process';
import { promisify } from 'util';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import {
  generateAudio,
  transcribeAudio,
  processAudio,
  prepareAudio,
  applyAudioSpeed,
  cleanupFiles,
  getAudioDuration,
  getAudioDurationInSeconds,
  getAudioSampleRate
} from './utils/audioUtils.js';
import fetch from 'node-fetch';
import { DEFAULT_HOOK_PROMPT, DEFAULT_SCRIPT_PROMPT, DEFAULT_REFINE_PROMPT, DEFAULT_REFINE_HOOK_PROMPT, DEFAULT_REWRITE_SCRIPT_PROMPT, HOOK_TOPICS } from './config/prompts.js';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize dotenv
dotenv.config();

// Supabase Configuration
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const supabase = (supabaseUrl && supabaseServiceKey) ? createClient(supabaseUrl, supabaseServiceKey) : null;

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// --- Serve Frontend Static Files ---
const __frontendDist = path.resolve(__dirname, '..', 'dist');
app.use(express.static(__frontendDist));

// --- Serve Backend Static Assets ---
app.use('/videos', express.static(path.join(__dirname, 'public/videos')));
app.use('/audio', express.static(path.join(__dirname, 'public/audio')));
app.use('/images', express.static(path.join(__dirname, 'public/images')));
app.use('/fonts', express.static(path.join(__dirname, 'public/fonts')));
app.use('/assets', express.static(path.join(__dirname, 'public/assets')));
app.use('/background-videos', express.static(path.join(__dirname, 'public/background-videos')));
app.use('/remotion-public', express.static(path.join(__dirname, 'remotion/public')));

// Ensure directories exist
const publicDir = path.join(__dirname, 'public');
const videosDir = path.join(publicDir, 'videos');
const audioDir = path.join(publicDir, 'audio');
const imagesDir = path.join(publicDir, 'images');
const thumbnailsDir = path.join(publicDir, 'images', 'thumbnails');
const dataDir = path.join(__dirname, 'data');

// Data file paths
const profilesFile = path.join(dataDir, 'profiles.json');
const settingsFile = path.join(dataDir, 'settings.json');
const videoGenerationFile = path.join(dataDir, 'video_generation.json');
const videosFile = path.join(dataDir, 'videos.json');

// Track recently used topics to ensure variety (stores last N topics to avoid)
const recentTopicsFile = path.join(dataDir, 'recent_topics.json');
const MAX_RECENT_TOPICS = 20; // Don't repeat any topic until at least 20 others have been used

if (!fs.existsSync(thumbnailsDir)) {
  fs.mkdirSync(thumbnailsDir, { recursive: true });
}
if (!fs.existsSync(audioDir)) {
  fs.mkdirSync(audioDir, { recursive: true });
}
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Helper to get recent topics
function getRecentTopics() {
  try {
    if (fs.existsSync(recentTopicsFile)) {
      const data = fs.readFileSync(recentTopicsFile, 'utf8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error reading recent topics:', error);
  }
  return [];
}

// Helper to save a used topic
function saveUsedTopic(topic) {
  try {
    let recentTopics = getRecentTopics();
    // Add new topic to the end
    recentTopics.push(topic);
    // Keep only the last N topics
    if (recentTopics.length > MAX_RECENT_TOPICS) {
      recentTopics = recentTopics.slice(-MAX_RECENT_TOPICS);
    }
    fs.writeFileSync(recentTopicsFile, JSON.stringify(recentTopics, null, 2));
  } catch (error) {
    console.error('Error saving used topic:', error);
  }
}

// Helper to select a random topic that hasn't been used recently
function selectRandomTopic(allTopics) {
  const recentTopics = getRecentTopics();
  // Filter out recently used topics
  const availableTopics = allTopics.filter(topic => !recentTopics.includes(topic));

  // If all topics have been used recently, reset and use all topics
  const topicsToChooseFrom = availableTopics.length > 0 ? availableTopics : allTopics;

  // Select random topic
  const randomIndex = Math.floor(Math.random() * topicsToChooseFrom.length);
  const selectedTopic = topicsToChooseFrom[randomIndex];

  // Save this topic as recently used
  saveUsedTopic(selectedTopic);

  console.log(`[Topic Selection] Available: ${topicsToChooseFrom.length}/${allTopics.length}, Selected: ${selectedTopic}`);

  return selectedTopic;
}

// Helper to generate thumbnail
async function generateThumbnail(videoPath, videoId) {
  const thumbnailFilename = `${videoId}-thumbnail.jpg`;
  const thumbnailPath = path.join(thumbnailsDir, thumbnailFilename);

  // If thumbnail already exists, return its URL
  if (fs.existsSync(thumbnailPath)) {
    return `http://localhost:${PORT}/images/thumbnails/${thumbnailFilename}`;
  }

  try {
    // Extract frame at 1 second mark
    await execAsync(`ffmpeg -i "${videoPath}" -ss 00:00:01.000 -vframes 1 "${thumbnailPath}"`);
    return `http://localhost:${PORT}/images/thumbnails/${thumbnailFilename}`;
  } catch (error) {
    console.error('Error generating thumbnail:', error);
    return '';
  }
}

// Helper to save video metadata
function saveLocalVideo(videoData) {
  try {
    let videos = [];
    if (fs.existsSync(videosFile)) {
      const data = fs.readFileSync(videosFile, 'utf8');
      videos = JSON.parse(data);
    }

    // Check if video already exists to update it
    const existingIndex = videos.findIndex(v => v.id === videoData.id);
    if (existingIndex >= 0) {
      videos[existingIndex] = { ...videos[existingIndex], ...videoData };
    } else {
      videos.push(videoData);
    }

    fs.writeFileSync(videosFile, JSON.stringify(videos, null, 2));
    console.log('Saved video metadata locally:', videoData.id);
  } catch (error) {
    console.error('Error saving video metadata:', error);
  }
}

// Helper to get local videos
function getLocalVideos(userId) {
  try {
    let videos = [];
    if (fs.existsSync(videosFile)) {
      const data = fs.readFileSync(videosFile, 'utf8');
      videos = JSON.parse(data);
    }

    // Filter by userId if provided
    if (userId) {
      videos = videos.filter(v => v.user_id === userId);
    }

    return videos;
  } catch (error) {
    console.error('Error reading local videos:', error);
    return [];
  }
}

// Helper to get user settings
function getLocalSettings(userId) {
  try {
    if (fs.existsSync(settingsFile)) {
      const data = fs.readFileSync(settingsFile, 'utf8');
      const allSettings = JSON.parse(data);
      return allSettings[userId] || {};
    }
  } catch (error) {
    console.error('Error reading settings file:', error);
  }
  return {};
}

// Helper to save user settings
function saveLocalSettings(userId, settings) {
  try {
    let allSettings = {};
    if (fs.existsSync(settingsFile)) {
      const data = fs.readFileSync(settingsFile, 'utf8');
      allSettings = JSON.parse(data);
    }

    allSettings[userId] = { ...allSettings[userId], ...settings };
    fs.writeFileSync(settingsFile, JSON.stringify(allSettings, null, 2));
    console.log(`Saved settings for user ${userId}`);
  } catch (error) {
    console.error('Error saving settings file:', error);
    throw error;
  }
}

// Helper to save local profiles
function saveLocalProfiles(userId, profiles) {
  try {
    let allProfiles = {};
    if (fs.existsSync(profilesFile)) {
      const data = fs.readFileSync(profilesFile, 'utf8');
      allProfiles = JSON.parse(data);
    }

    allProfiles[userId] = profiles;
    fs.writeFileSync(profilesFile, JSON.stringify(allProfiles, null, 2));
    console.log(`Saved ${profiles.length} profiles for user ${userId}`);
  } catch (error) {
    console.error('Error saving profiles file:', error);
    throw error;
  }
}

// Helper to backfill existing videos
function backfillLocalVideos(userId) {
  try {
    let existingVideos = getLocalVideos(userId);
    const existingFiles = new Set(existingVideos.map(v => path.basename(v.video_url)));
    let updated = false;

    if (!fs.existsSync(videosDir)) return existingVideos;

    const files = fs.readdirSync(videosDir).filter(f => f.endsWith('.mp4'));

    // Check for new files
    files.forEach(file => {
      if (!existingFiles.has(file)) {
        const filePath = path.join(videosDir, file);
        const stats = fs.statSync(filePath);

        // Create a basic video entry for existing files
        const videoId = path.basename(file, '.mp4'); // Use filename as ID
        const videoEntry = {
          id: videoId,
          user_id: userId || 'unknown', // We might not know the user
          title: `Imported Video ${new Date(stats.birthtime).toLocaleDateString()}`,
          thumbnail_url: '', // Will be generated below
          video_url: `http://localhost:${PORT}/videos/${file}`,
          channel_name: 'Unknown',
          created_at: stats.birthtime.toISOString(),
          duration: 0, // Unknown duration
          views: 0,
          hook_text: '',
          script_text: ''
        };

        existingVideos.push(videoEntry);
        updated = true;
      }
    });

    // Generate thumbnails for all videos that lack them
    for (let i = 0; i < existingVideos.length; i++) {
      const video = existingVideos[i];
      if (!video.thumbnail_url) {
        const videoFilename = path.basename(video.video_url);
        const videoPath = path.join(videosDir, videoFilename);

        if (fs.existsSync(videoPath)) {
          try {
            const videoId = video.id;
            const thumbnailFilename = `${videoId}-thumbnail.jpg`;
            const thumbnailPath = path.join(thumbnailsDir, thumbnailFilename);

            // Only generate if thumbnail doesn't exist
            if (!fs.existsSync(thumbnailPath)) {
              execSync(`ffmpeg -i "${videoPath}" -ss 00:00:01.000 -vframes 1 "${thumbnailPath}"`);
            }

            video.thumbnail_url = `http://localhost:${PORT}/images/thumbnails/${thumbnailFilename}`;
            updated = true;
          } catch (e) {
            console.error(`Failed to generate thumbnail for ${videoFilename}:`, e.message);
          }
        }
      }
    }

    if (updated) {
      fs.writeFileSync(videosFile, JSON.stringify(existingVideos, null, 2));
    }

    return existingVideos;
  } catch (error) {
    console.error('Error backfilling videos:', error);
    return [];
  }
}

// Helper to get local video generation records
function getLocalVideoGenerations(userId) {
  try {
    if (fs.existsSync(videoGenerationFile)) {
      const data = fs.readFileSync(videoGenerationFile, 'utf8');
      const allGenerations = JSON.parse(data);
      return allGenerations[userId] || [];
    }
  } catch (error) {
    console.error('Error reading video generation file:', error);
  }
  return [];
}

// Helper to save local video generation record
function saveLocalVideoGeneration(userId, videoData) {
  try {
    let allGenerations = {};
    if (fs.existsSync(videoGenerationFile)) {
      const data = fs.readFileSync(videoGenerationFile, 'utf8');
      allGenerations = JSON.parse(data);
    }

    if (!allGenerations[userId]) {
      allGenerations[userId] = [];
    }

    // Check if we're updating an existing record or adding a new one
    const existingIndex = allGenerations[userId].findIndex(v => v.id === videoData.id);
    if (existingIndex >= 0) {
      // Merge with existing data to preserve fields not passed in update
      allGenerations[userId][existingIndex] = { ...allGenerations[userId][existingIndex], ...videoData };
    } else {
      allGenerations[userId].unshift(videoData); // Add new to top
    }

    fs.writeFileSync(videoGenerationFile, JSON.stringify(allGenerations, null, 2));
    return allGenerations[userId].find(v => v.id === videoData.id);
  } catch (error) {
    console.error('Error saving video generation file:', error);
    throw error;
  }
}

// Helper to delete local video generation record
function deleteLocalVideoGeneration(userId, videoId) {
  try {
    if (fs.existsSync(videoGenerationFile)) {
      const data = fs.readFileSync(videoGenerationFile, 'utf8');
      const allGenerations = JSON.parse(data);

      if (allGenerations[userId]) {
        allGenerations[userId] = allGenerations[userId].filter(v => v.id !== videoId);
        fs.writeFileSync(videoGenerationFile, JSON.stringify(allGenerations, null, 2));
        return true;
      }
    }
    return false;
  } catch (error) {
    console.error('Error deleting video generation record:', error);
    throw error;
  }
}

/**
 * Sanitizes word timings to prevent freezing and overlaps.
 * Strategy: Conservative - NEVER change start times, only clamp durations and fix overlaps.
 */
function sanitizeWordTimings(timings, fps = 30) {
  if (!timings || timings.length === 0) return timings;

  console.log('Sanitizing word timings...');
  const MAX_DURATION_SEC = 1.5;
  const MAX_DURATION_FRAMES = Math.ceil(MAX_DURATION_SEC * fps);
  let adjustedCount = 0;

  return timings.map((word, index) => {
    const nextWord = timings[index + 1];
    let newEndFrame = word.endFrame;
    let wasAdjusted = false;

    // 1. Clamp excessive duration (prevent "freeze")
    const duration = newEndFrame - word.startFrame;
    if (duration > MAX_DURATION_FRAMES) {
      const oldEnd = newEndFrame;
      newEndFrame = word.startFrame + MAX_DURATION_FRAMES;
      console.log(`[Sanitize] Clamped word "${word.text}": duration ${duration} -> ${MAX_DURATION_FRAMES} frames (End: ${oldEnd} -> ${newEndFrame})`);
      wasAdjusted = true;
    }

    // 2. Prevent overlap with next word (preserve next word's start)
    if (nextWord) {
      if (newEndFrame > nextWord.startFrame) {
        const oldEnd = newEndFrame;
        // End exactly when the next one starts
        newEndFrame = nextWord.startFrame;

        // Safety check: ensure we have at least 1 frame duration
        if (newEndFrame <= word.startFrame) {
          newEndFrame = word.startFrame + 1;
        }

        console.log(`[Sanitize] Trimmed overlap for "${word.text}": End ${oldEnd} -> ${newEndFrame} (Next starts at ${nextWord.startFrame})`);
        wasAdjusted = true;
      }
    }

    if (wasAdjusted) adjustedCount++;

    return {
      ...word,
      endFrame: newEndFrame
    };
  });
}

async function renderHookVideo(
  hookAudioPath,
  scriptAudioPath,
  channelName,
  channelImageUrl,
  hookText,
  scriptText,
  outputPath,
  openaiApiKey,
  elevenlabsApiKey,
  channelStyle = 'grouped',
  font = 'Jellee',
  fontUrl = null,
  has_background_music = false,
  background_music_volume = 0.08,
  subtitle_size = 64,
  stroke_size = 8,
  res,
  filesToCleanup,
  background_video_type = 'gameplay',
  userId,
  timestamp,
  openrouterApiKey = null,
  hook_animation_type = 'fall',
  customVideoPath = null,
  precomputedWordTimings = null,
  scriptColors = null
) {
  try {
    console.log('Starting local video generation...');

    // 1. Get durations
    const { stdout: hookDurationStdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${hookAudioPath}"`);
    const hookDurationInSeconds = parseFloat(hookDurationStdout);

    const { stdout: scriptDurationStdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${scriptAudioPath}"`);
    const scriptDurationInSeconds = parseFloat(scriptDurationStdout);

    const totalDurationInSeconds = hookDurationInSeconds + scriptDurationInSeconds;
    const fps = 30;
    const totalFrames = Math.ceil(totalDurationInSeconds * fps);

    // 2. Transcription
    console.log('Getting transcription...');
    let wordTimings;

    if (precomputedWordTimings) {
      console.log('Using precomputed word timings');
      wordTimings = precomputedWordTimings;
    } else {
      try {
        wordTimings = await transcribeAudio(scriptAudioPath, elevenlabsApiKey, openaiApiKey, channelStyle, openrouterApiKey);
      } catch (error) {
        console.error('Transcription failed, using fallback:', error);
        const words = scriptText.split(' ').filter(w => w.trim());
        const framesPerWord = Math.floor((scriptDurationInSeconds * fps) / words.length);
        wordTimings = words.map((word, i) => ({
          text: word,
          startFrame: i * framesPerWord,
          endFrame: (i + 1) * framesPerWord,
          color: 'white'
        }));
      }
    }

    // Apply script colors if provided
    if (scriptColors && wordTimings && scriptText) {
      console.log('Applying script colors to subtitles using text matching...');

      // Parse the original script into words (same way as frontend)
      const scriptWords = scriptText.split(/\s+/).filter(w => w.trim());

      // Create a map of normalized word -> color for faster lookup
      // Also track which script word indices have been matched
      const usedScriptIndices = new Set();

      wordTimings = wordTimings.map((wordTiming) => {
        const transcribedWord = wordTiming.text;

        // Normalize the transcribed word (lowercase, remove punctuation)
        const normalizedTranscribed = transcribedWord.toLowerCase().replace(/[^\w]/g, '');

        if (!normalizedTranscribed) {
          return wordTiming; // Skip empty words
        }

        // Find the best matching script word that hasn't been used yet
        let bestMatchIndex = -1;

        for (let i = 0; i < scriptWords.length; i++) {
          if (usedScriptIndices.has(i)) continue;

          const scriptWord = scriptWords[i];
          const normalizedScript = scriptWord.toLowerCase().replace(/[^\w]/g, '');

          // Check for exact match or close match
          if (normalizedTranscribed === normalizedScript) {
            bestMatchIndex = i;
            break;
          }

          // Check if one is a substring of the other (handles contractions, etc.)
          if (normalizedTranscribed.includes(normalizedScript) || normalizedScript.includes(normalizedTranscribed)) {
            if (bestMatchIndex === -1) {
              bestMatchIndex = i;
            }
          }
        }

        if (bestMatchIndex !== -1) {
          usedScriptIndices.add(bestMatchIndex);

          // Check if this script word has a color assigned
          if (scriptColors[bestMatchIndex]) {
            console.log(`Matched "${transcribedWord}" to script word "${scriptWords[bestMatchIndex]}" (index ${bestMatchIndex}) with color ${scriptColors[bestMatchIndex]}`);
            return { ...wordTiming, color: scriptColors[bestMatchIndex] };
          }
        }

        return wordTiming;
      });
    }

    res.write(JSON.stringify({ type: 'status_update', status: 'transcription_complete' }) + '\n\n');

    // Prepare audio URLs for Remotion
    const hookAudioUrlForRemotion = `http://localhost:${PORT}/audio/${path.basename(hookAudioPath)}`;
    const scriptAudioUrlForRemotion = `http://localhost:${PORT}/audio/${path.basename(scriptAudioPath)}`;

    // 3. Select and prepare background videos
    // Use fallback path if customVideoPath is empty or not provided
    const videoPath = customVideoPath || path.join(__dirname, 'public', 'background-videos');

    const debugLog = `\n\n==== BACKGROUND VIDEO DEBUG ${new Date().toISOString()} ====\ncustomVideoPath received: ${customVideoPath}\nFallback applied: ${!customVideoPath}\nFinal videoPath: ${videoPath}\nvideoPath exists: ${fs.existsSync(videoPath)}\n`;
    fs.appendFileSync(path.join(__dirname, 'debug.log'), debugLog);
    console.log('==== BACKGROUND VIDEO DEBUG ====');
    console.log('customVideoPath received:', customVideoPath);
    console.log('Using videoPath:', videoPath);
    console.log('videoPath exists:', fs.existsSync(videoPath));
    let backgroundVideoUrl = null;

    if (videoPath && fs.existsSync(videoPath)) {
      try {
        // Read all MP4 files from the custom video folder
        const videoFiles = fs.readdirSync(videoPath)
          .filter(file => file.toLowerCase().endsWith('.mp4'))
          .map(file => path.join(videoPath, file));

        console.log(`Found ${videoFiles.length} background videos in ${videoPath}`);

        if (videoFiles.length > 0) {
          // Shuffle the video files using Fisher-Yates algorithm for true randomization
          const shuffled = [...videoFiles];
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }

          // Get durations of videos and build an array that covers the total duration
          const videoSequence = [];
          let accumulatedDuration = 0;
          const targetDuration = totalDurationInSeconds;

          for (const videoFile of shuffled) {
            if (accumulatedDuration >= targetDuration) {
              break; // We have enough videos to cover the audio duration
            }

            try {
              // Get video duration using ffprobe
              const { stdout: videoDurationStdout } = await execAsync(
                `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoFile}"`
              );
              const videoDuration = parseFloat(videoDurationStdout);
              const videoDurationInFrames = Math.ceil(videoDuration * fps);

              // Serve via the background-videos static route
              const videoUrl = `http://localhost:${PORT}/background-videos/${path.basename(videoFile)}`;

              videoSequence.push({
                path: videoUrl,
                durationInSeconds: videoDuration,
                durationInFrames: videoDurationInFrames
              });

              accumulatedDuration += videoDuration;
              console.log(`Added background video: ${path.basename(videoFile)} (${videoDuration.toFixed(2)}s)`);
            } catch (err) {
              console.error(`Error getting duration for ${videoFile}:`, err.message);
            }
          }

          // If we have videos, use them
          if (videoSequence.length > 0) {
            backgroundVideoUrl = videoSequence;
            const msg = `Background video sequence ready: ${videoSequence.length} videos, total ${accumulatedDuration.toFixed(2)}s\n${JSON.stringify(backgroundVideoUrl, null, 2)}\n`;
            fs.appendFileSync(path.join(__dirname, 'debug.log'), msg);
            console.log(`Background video sequence ready: ${videoSequence.length} videos, total ${accumulatedDuration.toFixed(2)}s`);
            console.log('backgroundVideoUrl structure:', JSON.stringify(backgroundVideoUrl, null, 2));
          }
        } else {
          fs.appendFileSync(path.join(__dirname, 'debug.log'), 'No MP4 files found in custom video path\n');
          console.warn('No MP4 files found in custom video path');
        }
      } catch (error) {
        fs.appendFileSync(path.join(__dirname, 'debug.log'), `Error reading custom video path: ${error.message}\n`);
        console.error('Error reading custom video path:', error.message);
      }
    } else {
      const reason = `No custom video path provided or path does not exist\nReason: customVideoPath = ${customVideoPath}, exists = ${customVideoPath ? fs.existsSync(customVideoPath) : 'N/A'}\n`;
      fs.appendFileSync(path.join(__dirname, 'debug.log'), reason);
      console.log('No custom video path provided or path does not exist');
      console.log('Reason: customVideoPath =', customVideoPath, ', exists =', customVideoPath ? fs.existsSync(customVideoPath) : 'N/A');
    }


    // 4. Prepare Input Props
    // Ensure fontUrl is absolute for Remotion (which runs in a headless browser)
    let absoluteFontUrl = fontUrl;
    if (fontUrl && fontUrl.startsWith('/')) {
      absoluteFontUrl = `http://localhost:${PORT}${fontUrl}`;
    }
    const inputProps = {
      channelName,
      channelImage: channelImageUrl,
      hookText,
      audioUrl: hookAudioUrlForRemotion,
      audioDurationInSeconds: hookDurationInSeconds,
      hook_animation_type,
      subtitleText: scriptText,
      scriptAudioUrl: scriptAudioUrlForRemotion,
      scriptAudioDurationInSeconds: scriptDurationInSeconds,
      wordTimings,
      totalDurationInFrames: totalFrames,
      backgroundVideoPath: backgroundVideoUrl || [],
      channelStyle,
      font,
      fontUrl: absoluteFontUrl,
      has_background_music,
      background_music_volume,
      subtitle_size,
      stroke_size
    };

    // 4. Bundle
    console.log('Bundling Remotion project...');
    const bundled = await bundle(path.join(__dirname, 'remotion/index.tsx'));

    // 5. Select Composition
    const composition = await selectComposition({
      serveUrl: bundled,
      id: 'MainComposition',
      inputProps,
    });

    // 6. Render
    console.log('Rendering video...');
    res.write(JSON.stringify({ type: 'status_update', status: 'video_processing', progress: 10 }) + '\n\n');

    await renderMedia({
      composition,
      serveUrl: bundled,
      codec: 'h264',
      outputLocation: outputPath,
      inputProps,
      concurrency: Math.max(os.cpus().length, 8), // Use at least 8 threads, or all CPU cores
      disallowParallelEncoding: false,
      hardwareAcceleration: 'if-possible', // Use GPU encoding when available
      chromiumOptions: {
        gl: 'angle', // Better GPU support on Windows
        ignoreCertificateErrors: true,
        enableMultiProcessGpuRasterization: true,
        args: [
          '--disable-web-security',
          '--max-old-space-size=16384', // 16GB memory limit for browser process
          '--no-sandbox',
          '--disable-dev-shm-usage', // Use /tmp instead of /dev/shm for shared memory
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding',
          '--disable-features=TranslateUI',
          '--disable-ipc-flooding-protection',
          '--enable-features=NetworkService,NetworkServiceInProcess',
          '--force-color-profile=srgb',
          '--metrics-recording-only',
          '--enable-gpu-rasterization',
          '--enable-zero-copy',
          '--ignore-gpu-blocklist', // Force GPU usage even if blocklisted
          '--enable-accelerated-video-decode',
          '--enable-accelerated-mjpeg-decode',
          '--use-gl=desktop', // Use desktop OpenGL for better performance
          '--enable-native-gpu-memory-buffers',
          '--enable-gpu-memory-buffer-video-frames',
        ]
      },
      // Increase memory for the render process
      offthreadVideoCacheSizeInBytes: 1024 * 1024 * 1024 * 2, // 2GB cache for video frames
      onProgress: ({ progress }) => {
        const p = Math.floor(progress * 100);
        console.log(`Rendering: ${p}%`);
        res.write(JSON.stringify({ type: 'step_progress', stepId: 'video_generation', progress: p }) + '\n\n');

      }
    });

    console.log('Render complete:', outputPath);

    // 7. Generate Thumbnail
    const thumbnailPath = path.join(imagesDir, `thumbnail-${timestamp}.jpg`);
    try {
      await execAsync(`ffmpeg -i "${outputPath}" -ss 00:00:01 -frames:v 1 "${thumbnailPath}"`);
    } catch (e) {
      console.error('Thumbnail generation failed:', e);
    }

    // 8. Return Result (Local URLs)
    const videoUrl = `/videos/${path.basename(outputPath)}`;
    const thumbnailUrl = `/images/${path.basename(thumbnailPath)}`;
    const hookAudioUrl = `/audio/${path.basename(hookAudioPath)}`;
    const scriptAudioUrl = `/audio/${path.basename(scriptAudioPath)}`;

    // Save to DB if Supabase is available (metadata only)
    if (supabase) {
      try {
        await supabase.from('videos').insert({
          user_id: userId,
          title: hookText,
          thumbnail_url: thumbnailUrl,
          video_url: videoUrl,
          channel_name: channelName,
          hook_text: hookText,
          script_text: scriptText,
          duration: totalDurationInSeconds,
          created_at: new Date().toISOString()
        });
      } catch (e) {
        console.error('Supabase insert failed:', e);
      }
    }

    return { videoUrl, thumbnailUrl, hookAudio: hookAudioUrl, scriptAudio: scriptAudioUrl, hookVideo: videoUrl };

  } catch (error) {
    console.error('Error in renderHookVideo:', error);
    throw error;
  }
}

// Endpoint to serve local files from arbitrary paths (for custom video folders)
app.get('/api/serve-local-file', (req, res) => {
  const filePath = req.query.path;
  if (!filePath) {
    return res.status(400).send('Path is required');
  }
  res.sendFile(filePath);
});

// --- User Settings Endpoints ---

app.get('/api/user-settings/:userId', (req, res) => {
  const { userId } = req.params;
  const settings = getLocalSettings(userId);
  res.json(settings);
});

app.post('/api/save-user-settings', (req, res) => {
  const { userId, ...settings } = req.body;
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }
  try {
    saveLocalSettings(userId, settings);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

app.post('/api/save-channel-profiles', (req, res) => {
  const { userId, profiles } = req.body;
  if (!userId || !Array.isArray(profiles)) {
    return res.status(400).json({ error: 'User ID and profiles array are required' });
  }
  try {
    saveLocalProfiles(userId, profiles);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to save profiles' });
  }
});

app.get('/api/channel-profiles/:userId', (req, res) => {
  const { userId } = req.params;
  try {
    let profiles = [];
    if (fs.existsSync(profilesFile)) {
      const data = fs.readFileSync(profilesFile, 'utf8');
      const allProfiles = JSON.parse(data);
      profiles = allProfiles[userId] || [];
    }
    res.json({ profiles });
  } catch (error) {
    console.error('Error fetching profiles:', error);
    res.status(500).json({ error: 'Failed to fetch profiles' });
  }
});

// --- Video Generation Endpoints ---

app.get('/api/video-generation', (req, res) => {
  const { userId } = req.query;
  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }
  try {
    const videos = getLocalVideoGenerations(userId);
    res.json(videos);
  } catch (error) {
    console.error('Error fetching video generation records:', error);
    res.status(500).json({ error: 'Failed to fetch video generation records' });
  }
});

app.post('/api/video-generation', (req, res) => {
  const { userId, videoData } = req.body;
  if (!userId || !videoData) {
    return res.status(400).json({ error: 'User ID and video data are required' });
  }
  try {
    const savedVideo = saveLocalVideoGeneration(userId, videoData);
    res.json(savedVideo);
  } catch (error) {
    console.error('Error creating video generation record:', error);
    res.status(500).json({ error: 'Failed to create video generation record' });
  }
});

app.put('/api/video-generation', (req, res) => {
  const { userId, videoData } = req.body;
  if (!userId || !videoData || !videoData.id) {
    return res.status(400).json({ error: 'User ID and video data with ID are required' });
  }
  try {
    const savedVideo = saveLocalVideoGeneration(userId, videoData);
    res.json(savedVideo);
  } catch (error) {
    console.error('Error updating video generation record:', error);
    res.status(500).json({ error: 'Failed to update video generation record' });
  }
});

app.delete('/api/video-generation', (req, res) => {
  const { userId, videoId } = req.query;
  if (!userId || !videoId) {
    return res.status(400).json({ error: 'User ID and Video ID are required' });
  }
  try {
    const success = deleteLocalVideoGeneration(userId, videoId);
    if (success) {
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Video record not found' });
    }
  } catch (error) {
    console.error('Error deleting video generation record:', error);
    res.status(500).json({ error: 'Failed to delete video generation record' });
  }
});

// --- Script Generation Endpoint ---

app.post('/api/generate-script', async (req, res) => {
  const { openaiApiKey, openrouterApiKey, openrouterModel, hookOnly, customHook, userId } = req.body;

  // Get user settings for prompts
  const userSettings = getLocalSettings(userId);
  const hookPrompt = userSettings.hookSystemPrompt || DEFAULT_HOOK_PROMPT;
  const scriptPrompt = userSettings.scriptSystemPrompt || DEFAULT_SCRIPT_PROMPT;

  // Determine which API to use (prefer OpenRouter)
  const useOpenRouter = !!openrouterApiKey;
  let apiKey = useOpenRouter ? openrouterApiKey : openaiApiKey;

  if (apiKey) {
    apiKey = apiKey.trim();
  }

  console.log(`[Generate Script] Using ${useOpenRouter ? 'OpenRouter' : 'OpenAI'}`);
  console.log(`[Generate Script] API Key (masked): ${apiKey ? apiKey.substring(0, 8) + '...' : 'MISSING'}`);

  if (!apiKey) {
    return res.status(400).json({ error: 'API key is required' });
  }

  try {
    if (hookOnly) {
      // Generate hook only (non-streaming)
      // Select a random topic that hasn't been used recently
      const randomTopic = selectRandomTopic(HOOK_TOPICS);

      const messages = [
        { role: 'system', content: hookPrompt },
        { role: 'user', content: `Generate a hook about: ${randomTopic}` }
      ];

      let generatedHook = '';

      if (useOpenRouter) {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'http://localhost:3000',
          },
          body: JSON.stringify({
            model: openrouterModel || 'anthropic/claude-3.7-sonnet:thinking',
            messages
          })
        });

        if (!response.ok) {
          throw new Error(`OpenRouter API error: ${response.statusText}`);
        }

        const data = await response.json();
        generatedHook = data.choices[0].message.content.trim();
      } else {
        // Use OpenAI
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'gpt-4',
            messages
          })
        });

        if (!response.ok) {
          throw new Error(`OpenAI API error: ${response.statusText}`);
        }

        const data = await response.json();
        generatedHook = data.choices[0].message.content.trim();
      }

      return res.json({ success: true, hook: generatedHook });
    } else {
      // Generate script from hook (with streaming via SSE)
      if (!customHook) {
        return res.status(400).json({ error: 'Hook is required for script generation' });
      }

      // Set headers for SSE
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      });

      // Send initial status
      res.write(`event: status\ndata: ${JSON.stringify({ step: 'initializing', progress: 0 })}\n\n`);

      const messages = [
        { role: 'system', content: scriptPrompt },
        { role: 'user', content: customHook }
      ];

      let generatedScript = '';

      // Update status
      res.write(`event: status\ndata: ${JSON.stringify({ step: 'generating_script', progress: 30 })}\n\n`);

      if (useOpenRouter) {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'http://localhost:3000',
          },
          body: JSON.stringify({
            model: openrouterModel || 'anthropic/claude-3.7-sonnet:thinking',
            messages
          })
        });

        if (!response.ok) {
          const errorBody = await response.text();
          console.error(`[Generate Script] OpenRouter API error: ${response.status} ${response.statusText}`);
          console.error(`[Generate Script] Error Body: ${errorBody}`);
          res.write(`event: error\ndata: ${JSON.stringify({ message: `OpenRouter API error: ${response.statusText}. Details: ${errorBody}` })}\n\n`);
          return res.end();
        }

        const data = await response.json();
        generatedScript = data.choices[0].message.content.trim();
      } else {
        // Use OpenAI
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'gpt-4',
            messages
          })
        });

        if (!response.ok) {
          res.write(`event: error\ndata: ${JSON.stringify({ message: `OpenAI API error: ${response.statusText}` })}\n\n`);
          return res.end();
        }

        const data = await response.json();
        generatedScript = data.choices[0].message.content.trim();
      }

      // Clean the script (extract content from Hook:/Story: format if present)
      let cleanedScript = generatedScript;
      const storyMatch = generatedScript.match(/Story:\s*([\s\S]*)/i);
      if (storyMatch) {
        cleanedScript = storyMatch[1].trim();
      }

      // Update status to refining
      res.write(`event: status\ndata: ${JSON.stringify({ step: 'refining', progress: 80 })}\n\n`);

      // Send final data
      res.write(`event: data\ndata: ${JSON.stringify({ script: cleanedScript })}\n\n`);
      res.end();
    }
  } catch (error) {
    console.error('Error generating script:', error);
    if (hookOnly) {
      return res.status(500).json({ error: error.message || 'Failed to generate hook' });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ message: error.message || 'Failed to generate script' })}\n\n`);
      res.end();
    }
  }
});

// Refine/rewrite script endpoint
app.post('/api/refine-script', async (req, res) => {
  const { script, openrouterApiKey, openrouterModel, userId } = req.body;

  if (!script || !script.trim()) {
    return res.status(400).json({ success: false, error: 'Script is required' });
  }

  if (!openrouterApiKey) {
    return res.status(400).json({ success: false, error: 'OpenRouter API key is required' });
  }

  console.log(`[Refine Script] Starting refinement for user ${userId}`);

  try {
    const messages = [
      { role: 'system', content: DEFAULT_REFINE_PROMPT },
      { role: 'user', content: script }
    ];

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openrouterApiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',
      },
      body: JSON.stringify({
        model: openrouterModel || 'anthropic/claude-3.7-sonnet:thinking',
        messages
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Refine Script] API error:', errorText);
      throw new Error(`OpenRouter API error: ${response.statusText}`);
    }

    const data = await response.json();
    const refinedScript = data.choices[0].message.content.trim();

    console.log(`[Refine Script] Successfully refined script (${script.split(' ').length} -> ${refinedScript.split(' ').length} words)`);

    return res.json({ success: true, refinedScript });
  } catch (error) {
    console.error('[Refine Script] Error:', error);
    return res.status(500).json({ success: false, error: error.message || 'Failed to refine script' });
  }
});

// Refine/rewrite hook endpoint
app.post('/api/refine-hook', async (req, res) => {
  const { hook, openrouterApiKey, openrouterModel, userId } = req.body;

  if (!hook || !hook.trim()) {
    return res.status(400).json({ success: false, error: 'Hook is required' });
  }

  if (!openrouterApiKey) {
    return res.status(400).json({ success: false, error: 'OpenRouter API key is required' });
  }

  console.log(`[Refine Hook] Starting refinement for user ${userId}`);

  try {
    const messages = [
      { role: 'system', content: DEFAULT_REFINE_HOOK_PROMPT },
      { role: 'user', content: hook }
    ];

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openrouterApiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',
      },
      body: JSON.stringify({
        model: openrouterModel || 'anthropic/claude-3.7-sonnet:thinking',
        messages
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Refine Hook] API error:', errorText);
      throw new Error(`OpenRouter API error: ${response.statusText}`);
    }

    const data = await response.json();
    const refinedHook = data.choices[0].message.content.trim();

    console.log(`[Refine Hook] Successfully refined hook`);

    return res.json({ success: true, refinedHook });
  } catch (error) {
    console.error('[Refine Hook] Error:', error);
    return res.status(500).json({ success: false, error: error.message || 'Failed to refine hook' });
  }
});

// Rewrite script endpoint (more aggressive than refine)
app.post('/api/rewrite-script', async (req, res) => {
  const { script, openrouterApiKey, openrouterModel, userId } = req.body;

  if (!script || !script.trim()) {
    return res.status(400).json({ success: false, error: 'Script is required' });
  }

  if (!openrouterApiKey) {
    return res.status(400).json({ success: false, error: 'OpenRouter API key is required' });
  }

  console.log(`[Rewrite Script] Starting rewrite for user ${userId}`);

  try {
    const messages = [
      { role: 'system', content: DEFAULT_REWRITE_SCRIPT_PROMPT },
      { role: 'user', content: script }
    ];

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openrouterApiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',
      },
      body: JSON.stringify({
        model: openrouterModel || 'anthropic/claude-3.7-sonnet:thinking',
        messages
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Rewrite Script] API error:', errorText);
      throw new Error(`OpenRouter API error: ${response.statusText}`);
    }

    const data = await response.json();
    const rewrittenScript = data.choices[0].message.content.trim();

    console.log(`[Rewrite Script] Successfully rewrote script (${script.split(' ').length} -> ${rewrittenScript.split(' ').length} words)`);

    return res.json({ success: true, rewrittenScript });
  } catch (error) {
    console.error('[Rewrite Script] Error:', error);
    return res.status(500).json({ success: false, error: error.message || 'Failed to rewrite script' });
  }
});

// Routes
app.post('/generate-video', async (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'application/json',
    'Transfer-Encoding': 'chunked'
  });

  try {
    const {
      hook, script, userId, channelId, channelName, channelImageUrl,
      channelFont, channelFontUrl, channelVoiceId, channelStyle, elevenlabsApiKey,
      elevenlabsVoiceModel, openaiApiKey, openrouterApiKey, openrouterModel,
      subtitle_size, stroke_size, has_background_music, background_music_volume,
      background_video_type, hook_animation_type, audioSpeedPitch, customVideoPath,
      audio_speed, pitch_up
    } = req.body;

    // Load local settings
    const localSettings = getLocalSettings(userId);

    // Merge keys: request body takes precedence, then local settings
    const finalOpenaiApiKey = openaiApiKey || localSettings.openaiApiKey;
    const finalElevenlabsApiKey = elevenlabsApiKey || localSettings.elevenlabsApiKey;
    const finalOpenrouterApiKey = openrouterApiKey || localSettings.openrouterApiKey;

    // Determine final audio speed and pitch settings
    const finalAudioSpeed = audio_speed || audioSpeedPitch || localSettings.audioSpeedPitch || 1.3;
    const finalPitchUp = pitch_up !== undefined ? pitch_up : false;

    const timestamp = Date.now();
    const hookAudioPath = path.join(audioDir, `${timestamp}-hook.mp3`);
    const scriptAudioPath = path.join(audioDir, `${timestamp}-script.mp3`);
    const outputPath = path.join(videosDir, `${timestamp}-video.mp4`);

    // Generate Audio (ElevenLabs)
    res.write(JSON.stringify({ type: 'status_update', status: 'audio_processing' }) + '\n\n');
    const hookAudioBuffer = await generateAudio(hook, finalElevenlabsApiKey, channelVoiceId, 'eleven_multilingual_v2');
    fs.writeFileSync(hookAudioPath, hookAudioBuffer);
    const scriptAudioBuffer = await generateAudio(script, finalElevenlabsApiKey, channelVoiceId, 'eleven_multilingual_v2');
    fs.writeFileSync(scriptAudioPath, scriptAudioBuffer);

    // Process Audio (Silence Removal + Speed/Pitch)
    console.log('Processing audio:', { finalAudioSpeed, finalPitchUp });

    // Process hook audio (isHook=true)
    await processAudio(hookAudioPath, hookAudioPath, finalAudioSpeed, finalPitchUp, true, finalAudioSpeed);

    // Process script audio (isHook=false)
    // New flow: Prepare -> Transcribe -> Speed Up
    console.log('Processing script audio...');
    let scriptWordTimings = null;
    try {
      // 1. Prepare (remove silence)
      const scriptAudioClean = scriptAudioPath + '.clean.wav';
      await prepareAudio(scriptAudioPath, scriptAudioClean, false); // isHook=false

      // 2. Transcribe (on clean, normal speed audio)
      console.log('Transcribing script audio (normal speed)...');
      const rawTimings = await transcribeAudio(scriptAudioClean, finalElevenlabsApiKey, finalOpenaiApiKey, channelStyle, finalOpenrouterApiKey);

      // 3. Adjust timings for speed
      if (finalAudioSpeed !== 1.0) {
        console.log(`Adjusting timestamps for ${finalAudioSpeed}x speed...`);
        scriptWordTimings = rawTimings.map(w => ({
          ...w,
          startFrame: Math.round(w.startFrame / finalAudioSpeed),
          endFrame: Math.round(w.endFrame / finalAudioSpeed)
        }));
      } else {
        scriptWordTimings = rawTimings;
      }

      // 4. Apply Speed (on clean audio -> final output)
      await applyAudioSpeed(scriptAudioClean, scriptAudioPath, finalAudioSpeed);

      // Cleanup temp
      await cleanupFiles([scriptAudioClean]);

      console.log('Script audio processed and transcribed successfully');
    } catch (err) {
      console.error('Error processing script audio:', err);
      // Fallback to old method if something fails (though we should probably throw)
      await processAudio(scriptAudioPath, scriptAudioPath, finalAudioSpeed, finalPitchUp, false, finalAudioSpeed);
    }

    // --- SANITIZE TIMINGS ---
    if (scriptWordTimings && scriptWordTimings.length > 0) {
      scriptWordTimings = sanitizeWordTimings(scriptWordTimings);
    }
    // ------------------------

    // --- ENFORCE MAX DURATION (179 seconds) ---
    const MAX_VIDEO_DURATION = 179;
    const hookDuration = await getAudioDurationInSeconds(hookAudioPath);
    const scriptDuration = await getAudioDurationInSeconds(scriptAudioPath);
    const totalDuration = hookDuration + scriptDuration;

    if (totalDuration > 180) {
      console.log(`Total duration ${totalDuration.toFixed(2)}s exceeds 3 minutes. Re-processing to fit ${MAX_VIDEO_DURATION}s...`);

      // Calculate the required speed multiplier
      const requiredSpeed = totalDuration / MAX_VIDEO_DURATION;
      console.log(`Required speed multiplier: ${requiredSpeed.toFixed(3)}x (was ${finalAudioSpeed}x)`);

      // Re-process hook audio with new speed (use temp file since FFmpeg can't edit in-place)
      const hookTempPath = hookAudioPath + '.temp.mp3';
      await applyAudioSpeed(hookAudioPath, hookTempPath, requiredSpeed);
      fs.unlinkSync(hookAudioPath);
      fs.renameSync(hookTempPath, hookAudioPath);

      // Re-process script audio with new speed
      const scriptTempPath = scriptAudioPath + '.temp.mp3';
      await applyAudioSpeed(scriptAudioPath, scriptTempPath, requiredSpeed);
      fs.unlinkSync(scriptAudioPath);
      fs.renameSync(scriptTempPath, scriptAudioPath);

      // Adjust word timings for the additional speed
      // When audio is sped up by requiredSpeed, frames need to be divided by that factor
      if (scriptWordTimings && scriptWordTimings.length > 0) {
        console.log(`Adjusting word timings: dividing frames by ${requiredSpeed.toFixed(3)}`);
        scriptWordTimings = scriptWordTimings.map(w => ({
          ...w,
          startFrame: Math.round(w.startFrame / requiredSpeed),
          endFrame: Math.round(w.endFrame / requiredSpeed)
        }));
        // Re-sanitize after adjustment
        scriptWordTimings = sanitizeWordTimings(scriptWordTimings);
      }

      const newHookDuration = await getAudioDurationInSeconds(hookAudioPath);
      const newScriptDuration = await getAudioDurationInSeconds(scriptAudioPath);
      console.log(`New durations: hook=${newHookDuration.toFixed(2)}s, script=${newScriptDuration.toFixed(2)}s, total=${(newHookDuration + newScriptDuration).toFixed(2)}s`);
    } else {
      console.log(`Total duration ${totalDuration.toFixed(2)}s is within limit. No re-processing needed.`);
    }
    // ------------------------------------------

    res.write(JSON.stringify({ type: 'status_update', status: 'audio_complete' }) + '\n\n');

    const result = await renderHookVideo(
      hookAudioPath, scriptAudioPath, channelName, channelImageUrl,
      hook, script, outputPath, finalOpenaiApiKey, finalElevenlabsApiKey,
      channelStyle, channelFont, channelFontUrl, !!has_background_music, background_music_volume, subtitle_size, stroke_size,
      res, [], background_video_type, userId, timestamp, finalOpenrouterApiKey, hook_animation_type, customVideoPath,
      scriptWordTimings
    );

    // Generate thumbnail
    const videoId = `${timestamp}-video`;
    const thumbnailUrl = await generateThumbnail(outputPath, videoId);

    // Save video metadata locally
    saveLocalVideo({
      id: videoId,
      user_id: userId,
      title: hook,
      thumbnail_url: thumbnailUrl,
      video_url: `http://localhost:${PORT}/videos/${path.basename(outputPath)}`,
      channel_name: channelName,
      created_at: new Date().toISOString(),
      duration: 0,
      views: 0,
      hook_text: hook,
      script_text: script
    });

    res.write(JSON.stringify({
      type: 'status_update',
      status: 'video_complete',
      hookAudio: result.hookAudio,
      scriptAudio: result.scriptAudio,
      hookVideo: result.hookVideo
    }) + '\n\n');
    res.end();

  } catch (error) {
    console.error(error);
    res.write(JSON.stringify({ type: 'status_update', status: 'error', message: error.message }) + '\n\n');
    res.end();
  }
});

// Keep the /api/generate-video endpoint for compatibility
app.post('/api/generate-video', async (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'application/json',
    'Transfer-Encoding': 'chunked'
  });

  try {
    const {
      hook, script, userId, channelId, channelName, channelImageUrl,
      channelFont, channelFontUrl, channelVoiceId, channelStyle, elevenlabsApiKey,
      elevenlabsVoiceModel, openaiApiKey, openrouterApiKey, openrouterModel,
      subtitle_size, stroke_size, has_background_music, background_music_volume,
      background_video_type, hook_animation_type, audioSpeedPitch, customVideoPath,
      audio_speed, pitch_up, scriptColors
    } = req.body;

    if (!hook || !script) {
      throw new Error('Hook and script text are required');
    }

    // Load local settings
    const localSettings = getLocalSettings(userId);

    // Merge keys: request body takes precedence, then local settings
    const finalOpenaiApiKey = openaiApiKey || localSettings.openaiApiKey;
    const finalElevenlabsApiKey = elevenlabsApiKey || localSettings.elevenlabsApiKey;
    const finalOpenrouterApiKey = openrouterApiKey || localSettings.openrouterApiKey;

    // Determine final audio speed and pitch settings
    const finalAudioSpeed = audio_speed || audioSpeedPitch || localSettings.audioSpeedPitch || 1.3;
    const finalPitchUp = pitch_up !== undefined ? pitch_up : false;

    const timestamp = Date.now();
    const hookAudioPath = path.join(audioDir, `${timestamp}-hook.mp3`);
    const scriptAudioPath = path.join(audioDir, `${timestamp}-script.mp3`);
    const outputPath = path.join(videosDir, `${timestamp}-video.mp4`);

    // Generate Audio (ElevenLabs)
    res.write(JSON.stringify({ type: 'status_update', status: 'audio_processing' }) + '\n\n');

    console.log('Starting hook audio generation...');
    let hookAudioBuffer;
    try {
      hookAudioBuffer = await generateAudio(hook, finalElevenlabsApiKey, channelVoiceId, 'eleven_multilingual_v2');
      console.log('Hook audio generated successfully');
    } catch (err) {
      console.error('Error generating hook audio:', err);
      throw new Error(`Hook audio generation failed: ${err.message}`);
    }
    fs.writeFileSync(hookAudioPath, hookAudioBuffer);

    // Add a small delay to prevent rate limiting (429)
    await new Promise(resolve => setTimeout(resolve, 1000));

    console.log('Starting script audio generation...');
    let scriptAudioBuffer;
    try {
      scriptAudioBuffer = await generateAudio(script, finalElevenlabsApiKey, channelVoiceId, 'eleven_multilingual_v2');
      console.log('Script audio generated successfully');
    } catch (err) {
      console.error('Error generating script audio:', err);
      throw new Error(`Script audio generation failed: ${err.message}`);
    }
    fs.writeFileSync(scriptAudioPath, scriptAudioBuffer);

    // Process Audio (Silence Removal + Speed/Pitch)
    console.log('Processing audio:', { finalAudioSpeed, finalPitchUp });

    // Process hook audio (isHook=true)
    console.log('Processing hook audio...');
    try {
      await processAudio(hookAudioPath, hookAudioPath, finalAudioSpeed, finalPitchUp, true, finalAudioSpeed);
      console.log('Hook audio processed successfully');
    } catch (err) {
      console.error('Error processing hook audio:', err);
      throw new Error(`Hook audio processing failed: ${err.message}`);
    }

    // Process script audio (isHook=false)
    console.log('Processing script audio...');
    let scriptWordTimings = null;
    try {
      // 1. Prepare (remove silence)
      const scriptAudioClean = scriptAudioPath + '.clean.wav';
      await prepareAudio(scriptAudioPath, scriptAudioClean, false); // isHook=false

      // 2. Transcribe (on clean, normal speed audio)
      console.log('Transcribing script audio (normal speed)...');
      const rawTimings = await transcribeAudio(scriptAudioClean, finalElevenlabsApiKey, finalOpenaiApiKey, channelStyle, finalOpenrouterApiKey);

      // 3. Adjust timings for speed
      if (finalAudioSpeed !== 1.0) {
        console.log(`Adjusting timestamps for ${finalAudioSpeed}x speed...`);
        scriptWordTimings = rawTimings.map(w => ({
          ...w,
          startFrame: Math.round(w.startFrame / finalAudioSpeed),
          endFrame: Math.round(w.endFrame / finalAudioSpeed)
        }));
      } else {
        scriptWordTimings = rawTimings;
      }

      // 4. Apply Speed (on clean audio -> final output)
      await applyAudioSpeed(scriptAudioClean, scriptAudioPath, finalAudioSpeed);

      // Cleanup temp
      await cleanupFiles([scriptAudioClean]);

      console.log('Script audio processed and transcribed successfully');
    } catch (err) {
      console.error('Error processing script audio:', err);
      // Fallback
      await processAudio(scriptAudioPath, scriptAudioPath, finalAudioSpeed, finalPitchUp, false, finalAudioSpeed);
    }

    // --- SANITIZE TIMINGS ---
    if (scriptWordTimings && scriptWordTimings.length > 0) {
      scriptWordTimings = sanitizeWordTimings(scriptWordTimings);
    }
    // ------------------------

    // --- ENFORCE MAX DURATION (179 seconds) ---
    const MAX_VIDEO_DURATION = 179;
    const hookDuration = await getAudioDurationInSeconds(hookAudioPath);
    const scriptDuration = await getAudioDurationInSeconds(scriptAudioPath);
    const totalDuration = hookDuration + scriptDuration;

    if (totalDuration > 180) {
      console.log(`Total duration ${totalDuration.toFixed(2)}s exceeds 3 minutes. Re-processing to fit ${MAX_VIDEO_DURATION}s...`);

      // Calculate the required speed multiplier
      const requiredSpeed = totalDuration / MAX_VIDEO_DURATION;
      console.log(`Required speed multiplier: ${requiredSpeed.toFixed(3)}x (was ${finalAudioSpeed}x)`);

      // Re-process hook audio with new speed (use temp file since FFmpeg can't edit in-place)
      const hookTempPath = hookAudioPath + '.temp.mp3';
      await applyAudioSpeed(hookAudioPath, hookTempPath, requiredSpeed);
      fs.unlinkSync(hookAudioPath);
      fs.renameSync(hookTempPath, hookAudioPath);

      // Re-process script audio with new speed
      const scriptTempPath = scriptAudioPath + '.temp.mp3';
      await applyAudioSpeed(scriptAudioPath, scriptTempPath, requiredSpeed);
      fs.unlinkSync(scriptAudioPath);
      fs.renameSync(scriptTempPath, scriptAudioPath);

      // Adjust word timings for the additional speed
      // When audio is sped up by requiredSpeed, frames need to be divided by that factor
      if (scriptWordTimings && scriptWordTimings.length > 0) {
        console.log(`Adjusting word timings: dividing frames by ${requiredSpeed.toFixed(3)}`);
        scriptWordTimings = scriptWordTimings.map(w => ({
          ...w,
          startFrame: Math.round(w.startFrame / requiredSpeed),
          endFrame: Math.round(w.endFrame / requiredSpeed)
        }));
        // Re-sanitize after adjustment
        scriptWordTimings = sanitizeWordTimings(scriptWordTimings);
      }

      const newHookDuration = await getAudioDurationInSeconds(hookAudioPath);
      const newScriptDuration = await getAudioDurationInSeconds(scriptAudioPath);
      console.log(`New durations: hook=${newHookDuration.toFixed(2)}s, script=${newScriptDuration.toFixed(2)}s, total=${(newHookDuration + newScriptDuration).toFixed(2)}s`);
    } else {
      console.log(`Total duration ${totalDuration.toFixed(2)}s is within limit. No re-processing needed.`);
    }
    // ------------------------------------------

    res.write(JSON.stringify({ type: 'status_update', status: 'audio_complete' }) + '\n\n');

    const result = await renderHookVideo(
      hookAudioPath, scriptAudioPath, channelName, channelImageUrl,
      hook, script, outputPath, finalOpenaiApiKey, finalElevenlabsApiKey,
      channelStyle, channelFont, channelFontUrl, !!has_background_music, background_music_volume, subtitle_size, stroke_size,
      res, [], background_video_type, userId, timestamp, finalOpenrouterApiKey, hook_animation_type, customVideoPath,
      scriptWordTimings, scriptColors
    );

    // Generate thumbnail
    const videoId = `${timestamp}-video`;
    const thumbnailUrl = await generateThumbnail(outputPath, videoId);

    // Save video metadata locally
    saveLocalVideo({
      id: videoId,
      user_id: userId,
      title: hook,
      thumbnail_url: thumbnailUrl,
      video_url: `http://localhost:${PORT}/videos/${path.basename(outputPath)}`,
      channel_name: channelName,
      created_at: new Date().toISOString(),
      duration: 0,
      views: 0,
      hook_text: hook,
      script_text: script
    });

    res.write(JSON.stringify({
      type: 'status_update',
      status: 'video_complete',
      hookAudio: result.hookAudio,
      scriptAudio: result.scriptAudio,
      hookVideo: result.hookVideo
    }) + '\n\n');
    res.end();

  } catch (error) {
    console.error(error);
    res.write(JSON.stringify({ type: 'status_update', status: 'error', message: error.message }) + '\n\n');
    res.end();
  }
});

// Endpoint to get local videos
app.get('/api/videos', (req, res) => {
  try {
    const userId = req.query.userId;
    // Backfill any existing videos that aren't in the JSON yet
    const videos = backfillLocalVideos(userId);
    res.json(videos);
  } catch (error) {
    console.error('Error fetching videos:', error);
    res.status(500).json({ error: 'Failed to fetch videos' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
