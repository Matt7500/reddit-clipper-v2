import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import { ElevenLabsClient } from "elevenlabs";

const execAsync = promisify(exec);

/**
 * Generates audio using ElevenLabs API
 * @param {string} text - The text to convert to speech
 * @param {string} apiKey - ElevenLabs API key
 * @param {string} voiceId - ElevenLabs voice ID
 * @param {string} modelId - ElevenLabs model ID
 * @returns {Promise<ArrayBuffer>} - ArrayBuffer containing the audio data
 */
export async function generateAudio(text, apiKey, voiceId, modelId) {
  const MAX_RETRIES = 3;
  const BASE_DELAY = 2000; // 2 seconds

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.log(`Generating audio (attempt ${attempt}/${MAX_RETRIES}) for text: "${text.substring(0, 30)}..." with voice ID: ${voiceId}`);
      console.log(`Model ID: ${modelId}`);

      const client = new ElevenLabsClient({ apiKey });

      const audioStream = await client.textToSpeech.convert(voiceId, {
        output_format: "mp3_44100_192",
        text: text,
        model_id: modelId,
        voice_settings: {
          stability: 0.6,
          similarity_boost: 0.75
        }
      });

      // Convert stream to buffer
      const chunks = [];
      for await (const chunk of audioStream) {
        chunks.push(Buffer.from(chunk));
      }

      const audioBuffer = Buffer.concat(chunks);
      console.log('Audio generated successfully');
      return audioBuffer;
    } catch (error) {
      console.error(`Error generating audio (attempt ${attempt}/${MAX_RETRIES}):`, error);

      // If it's the last attempt, throw the error
      if (attempt === MAX_RETRIES) {
        throw error;
      }

      // Calculate delay with exponential backoff
      const delay = BASE_DELAY * Math.pow(2, attempt - 1);
      console.log(`Waiting ${delay}ms before retry...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

/**
 * Gets audio duration using ffmpeg
 * @param {string} filePath - Path to the audio file
 * @returns {Promise<string>} - Duration in HH:MM:SS.MMM format
 */
export async function getAudioDuration(filePath) {
  try {
    const { stdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`);
    const durationInSeconds = parseFloat(stdout);

    // Convert seconds to HH:MM:SS format
    const hours = Math.floor(durationInSeconds / 3600);
    const minutes = Math.floor((durationInSeconds % 3600) / 60);
    const seconds = Math.floor(durationInSeconds % 60);
    const milliseconds = Math.floor((durationInSeconds % 1) * 1000);

    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`;
  } catch (error) {
    console.error('Error getting audio duration:', error);
    return 'unknown';
  }
}

/**
 * Gets audio duration in seconds as a raw number
 * @param {string} filePath - Path to the audio file
 * @returns {Promise<number>} - Duration in seconds
 */
export async function getAudioDurationInSeconds(filePath) {
  const { stdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`);
  return parseFloat(stdout);
}

/**
 * Gets audio sample rate using ffmpeg
 * @param {string} filePath - Path to the audio file
 * @returns {Promise<number>} - Sample rate in Hz
 */
export async function getAudioSampleRate(filePath) {
  const { stdout } = await execAsync(`ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of default=noprint_wrappers=1:nokey=1 "${filePath}"`);
  return parseInt(stdout.trim());
}

/**
 * Cleans up files
 * @param {string[]} files - Array of file paths to clean up
 * @returns {Promise<void>}
 */
export async function cleanupFiles(files) {
  for (const file of files) {
    try {
      if (fs.existsSync(file)) {
        await fs.promises.unlink(file);
        console.log(`Cleaned up file: ${file}`);
      }
    } catch (error) {
      console.error(`Error cleaning up file ${file}:`, error);
    }
  }
}

/**
 * Removes silence from the entire audio file using FFmpeg's silenceremove filter.
 * @param {string} inputFile - Path to input audio file
 * @param {string} outputFile - Path to output audio file
 * @param {number} silenceThresholdDb - Silence threshold in dB (default: -30.0)
 * @param {Object} options - Additional options for silence removal
 * @returns {Promise<boolean>} - Returns true if successful, false otherwise
 */
export async function removeSilence(inputFile, outputFile, silenceThresholdDb = -35.0, options = {}) {
  try {
    // Default options
    const {
      startThreshold = silenceThresholdDb,
      stopThreshold = silenceThresholdDb,
      startDuration = 0.05,  // 50ms minimum duration for silence at the start
      stopDuration = 0.05,   // 50ms minimum duration for silence in the middle/end
      detectionMethod = 'rms', // 'rms' is more aggressive than 'peak'
      startPeriods = 1,       // Number of silence periods to remove from start
      stopPeriods = -1        // -1 means all silence periods
    } = options;

    console.log(`Removing silence with thresholds: start=${startThreshold}dB, stop=${stopThreshold}dB`);
    console.log(`Silence durations: start=${startDuration}s, stop=${stopDuration}s, method=${detectionMethod}`);

    // Build ffmpeg command for silence removal
    // More aggressive parameters based on real-world testing
    const silenceFilter = (
      `silenceremove=start_periods=${startPeriods}:start_duration=${startDuration}:` +
      `start_threshold=${startThreshold}dB:detection=${detectionMethod},` +
      `silenceremove=stop_periods=${stopPeriods}:stop_duration=${stopDuration}:` +
      `stop_threshold=${stopThreshold}dB:detection=${detectionMethod}`
    );

    const command = `ffmpeg -i "${inputFile}" -af "${silenceFilter}" -y "${outputFile}"`;
    console.log(`Executing command: ${command}`);

    // Execute ffmpeg command
    const { stdout, stderr } = await execAsync(command);

    // FFmpeg outputs to stderr even on success, so we need to check for specific error indicators
    if (stderr) {
      console.log(`FFmpeg output: ${stderr}`);
      if (stderr.toLowerCase().includes('error') || stderr.toLowerCase().includes('invalid')) {
        console.error(`FFmpeg silence removal error detected`);
        return false;
      }
    }

    // Verify file exists and has content
    const fileExists = fs.existsSync(outputFile);
    if (fileExists) {
      try {
        const stats = fs.statSync(outputFile);
        console.log(`Output file size: ${stats.size} bytes`);

        // Get and log the duration difference to verify silence was removed
        const { stdout: originalDurationStdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputFile}"`);
        const { stdout: newDurationStdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${outputFile}"`);

        const originalDuration = parseFloat(originalDurationStdout);
        const newDuration = parseFloat(newDurationStdout);
        const reductionPercent = ((originalDuration - newDuration) / originalDuration) * 100;

        console.log(`Silence removal stats: Original=${originalDuration.toFixed(2)}s, New=${newDuration.toFixed(2)}s, Reduction=${reductionPercent.toFixed(1)}%`);

        if (stats.size < 1000) {
          console.warn('Output file is suspiciously small, might be corrupted');
        }
      } catch (err) {
        console.error(`Error checking output file: ${err.message}`);
      }
    } else {
      console.error('Output file was not created');
    }

    return fileExists;
  } catch (error) {
    console.error(`Error in silence removal: ${error.message}`);
    console.error(error.stack);
    return false;
  }
}

/**
 * Prepares audio by removing silence (with fallback)
 * @param {string} inputPath - Input file path
 * @param {string} outputPath - Output file path
 * @param {boolean} isHook - Whether it's a hook
 * @returns {Promise<void>}
 */
export async function prepareAudio(inputPath, outputPath, isHook = true) {
  // Adjust threshold parameters based on whether this is a hook or script
  const silenceThresholdDb = isHook ? -35.0 : -37.0; // More aggressive for scripts

  // Use different settings for hooks vs. scripts
  const silenceOptions = {
    startThreshold: silenceThresholdDb,
    stopThreshold: silenceThresholdDb,
    startDuration: isHook ? 0.05 : 0.08,   // Longer minimum for scripts
    stopDuration: isHook ? 0.05 : 0.08,
    detectionMethod: 'rms',   // More aggressive than peak
  };

  // Call the new removeSilence function
  const silenceRemoved = await removeSilence(inputPath, outputPath, silenceThresholdDb, silenceOptions);

  if (!silenceRemoved) {
    console.error('Silence removal failed, using original audio');
    await fs.promises.copyFile(inputPath, outputPath);
  }
}

/**
 * Applies speed/pitch change using pure resampling
 * @param {string} inputPath - Input file path
 * @param {string} outputPath - Output file path
 * @param {number} speedFactor - Speed multiplier
 * @returns {Promise<void>}
 */
export async function applyAudioSpeed(inputPath, outputPath, speedFactor) {
  const baseRate = await getAudioSampleRate(inputPath);

  // Calculate new sample rate for resampling
  // Formula: new_rate = old_rate * speed_multiplier
  const newSampleRate = Math.round(baseRate * speedFactor);
  console.log(`Target sample rate for resampling: ${newSampleRate} Hz (Base: ${baseRate} Hz * ${speedFactor}x)`);

  // Apply pure resampling
  console.log(`Applying pure resampling: asetrate=${newSampleRate}, resample back to ${baseRate}`);

  await execAsync(`ffmpeg -i "${inputPath}" -af "asetrate=${newSampleRate}" -ar ${baseRate} -y "${outputPath}"`);
}

/**
 * Processes audio: removes silences and speeds up
 * @param {string} inputPath - Path to input audio file
 * @param {string} outputPath - Path to output audio file
 * @param {number} speedFactor - Speed factor (default: 1.3)
 * @param {boolean} pitchUp - Whether to pitch up the audio (kept for compatibility)
 * @param {boolean} isHook - Whether the audio is a hook
 * @param {number|null} audioSpeed - Audio speed factor (1.0 to 2.0)
 * @returns {Promise<void>}
 */
export async function processAudio(inputPath, outputPath, speedFactor = 1.3, pitchUp = false, isHook = true, audioSpeed = null) {
  console.log('Processing audio with parameters:', {
    inputPath,
    outputPath,
    speedFactor,
    pitchUp,
    isHook,
    audioSpeed
  });

  // Get the base sample rate and duration of the input audio directly
  try {
    const { stdout: durationStdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputPath}"`);
    const currentDuration = parseFloat(durationStdout);

    console.log(`Original audio stats:`, {
      duration: currentDuration,
      audioSpeed: audioSpeed
    });

    // Use the new improved silence removal method
    const silenceRemovedTemp = outputPath + '.silence-removed.wav';

    await prepareAudio(inputPath, silenceRemovedTemp, isHook);

    // Determine the effective speed multiplier
    let effectiveSpeed = speedFactor;
    if (audioSpeed && audioSpeed > 0) {
      effectiveSpeed = audioSpeed;
      console.log(`Using user-defined audio speed: ${effectiveSpeed}x`);
    } else {
      console.log(`Using default speed factor: ${effectiveSpeed}x`);
    }

    await applyAudioSpeed(silenceRemovedTemp, outputPath, effectiveSpeed);

    // Clean up temporary files
    await cleanupFiles([silenceRemovedTemp]);

    // Verify final duration
    const { stdout: finalDurationStdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${outputPath}"`);
    const finalDuration = parseFloat(finalDurationStdout);

    console.log('Final audio duration:', {
      originalDuration: currentDuration,
      actualDuration: finalDuration,
      speedRatio: currentDuration / finalDuration
    });

  } catch (error) {
    console.error('Error processing audio:', error);
    throw error;
  }
}

/**
 * Transcribes audio and gets word-level timestamps
 * @param {string} audioPath - Path to the audio file
 * @param {string} elevenlabsApiKey - ElevenLabs API key
 * @param {string} openaiApiKey - OpenAI API key
 * @param {string} channelStyle - Channel style (default: 'grouped')
 * @param {string|null} openrouterApiKey - OpenRouter API key
 * @returns {Promise<Array>} - Array of processed words with timing
 */
export async function transcribeAudio(audioPath, elevenlabsApiKey, openaiApiKey, channelStyle = 'grouped', openrouterApiKey = null) {
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 2000; // 2 seconds

  // Validate API keys at the beginning
  if (!elevenlabsApiKey || elevenlabsApiKey.trim() === '') {
    console.error('ElevenLabs API key is missing or empty');
    throw new Error('ElevenLabs API key is required for transcription');
  }

  const hasOpenAI = openaiApiKey && openaiApiKey.trim() !== '';
  const hasOpenRouter = openrouterApiKey && openrouterApiKey.trim() !== '';

  if (!hasOpenAI && !hasOpenRouter) {
    console.warn('Neither OpenAI nor OpenRouter API key is available - color analysis will be skipped');
    // We'll continue without OpenAI/OpenRouter API key, but color analysis will be skipped
  } else if (hasOpenAI) {
    console.log('OpenAI API key is present for color analysis');
  } else {
    console.log('OpenRouter API key is present for color analysis');
  }

  // Helper function to process transcription response
  function processTranscriptionResponse(response) {
    // Process the words from the response
    const fps = 30;
    const processedWords = [];

    // Calculate frames for each word
    for (let i = 0; i < response.words.length; i++) {
      const word = response.words[i];
      const startFrame = Math.round(word.start * fps);
      const endFrame = Math.round(word.end * fps);

      processedWords.push({
        text: word.text,
        startFrame,
        endFrame,
        color: 'white' // Default color, will be updated later
      });
    }

    return processedWords;
  }

  // Helper function to create fallback word timings
  async function createFallbackWordTimings(audioPath, text, channelStyle) {
    console.log('Creating fallback word timings...');

    // Get audio duration
    const { stdout: durationStdout } = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${audioPath}"`);
    const durationInSeconds = parseFloat(durationStdout);

    // Split text into words or word groups
    let words;
    if (channelStyle === 'single') {
      words = text.split(' ').filter(word => word.trim() !== '');
    } else {
      // For grouped style, create groups of 2-4 words
      const allWords = text.split(' ').filter(word => word.trim() !== '');
      words = [];
      let currentGroup = '';
      let wordCount = 0;

      for (const word of allWords) {
        if (wordCount === 0) {
          currentGroup = word;
          wordCount = 1;
        } else if (wordCount < 3) {
          currentGroup += ' ' + word;
          wordCount++;
        } else {
          words.push(currentGroup);
          currentGroup = word;
          wordCount = 1;
        }
      }

      if (currentGroup) {
        words.push(currentGroup);
      }
    }

    // Calculate frames per word
    const fps = 30;
    const totalFrames = Math.ceil(durationInSeconds * fps);
    const framesPerWord = Math.floor(totalFrames / words.length);

    // Create evenly spaced word timings
    const processedWords = [];
    for (let i = 0; i < words.length; i++) {
      const startFrame = i * framesPerWord;
      const endFrame = (i === words.length - 1) ? totalFrames : (i + 1) * framesPerWord;

      processedWords.push({
        text: words[i],
        startFrame,
        endFrame,
        color: 'white' // Default color for fallback
      });
    }

    console.log(`Created fallback timings for ${processedWords.length} words`);
    return processedWords;
  }

  // Try to get transcription with retries using ElevenLabsClient
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.log(`Transcription attempt ${attempt}/${MAX_RETRIES} using ElevenLabsClient...`);

      // Validate the audio file before sending
      try {
        const stats = fs.statSync(audioPath);
        const fileSizeInMB = stats.size / (1024 * 1024);
        console.log(`Audio file size: ${fileSizeInMB.toFixed(2)} MB`);

        // Check if file exists and is not too large
        if (!stats.isFile()) {
          throw new Error(`Not a valid file: ${audioPath}`);
        }

        // ElevenLabs has a file size limit (check their docs for exact limit)
        if (fileSizeInMB > 25) {
          console.warn(`File size (${fileSizeInMB.toFixed(2)} MB) may exceed ElevenLabs limits`);
        }

        // Check file format using ffprobe
        const { stdout: formatInfo } = await execAsync(`ffprobe -v error -show_entries format=format_name -of default=noprint_wrappers=1:nokey=1 "${audioPath}"`);
        console.log(`Audio format: ${formatInfo.trim()}`);

        // ElevenLabs supports MP3, WAV, etc. - check if format is supported
        const supportedFormats = ['mp3', 'wav', 'mp4', 'm4a', 'webm'];
        const detectedFormat = formatInfo.trim().split(',')[0]; // Get the first format if multiple are detected

        if (!supportedFormats.includes(detectedFormat)) {
          console.warn(`Audio format ${detectedFormat} may not be supported by ElevenLabs`);
        }
      } catch (validationError) {
        console.error(`File validation error: ${validationError.message}`);
        throw validationError;
      }

      // Use ElevenLabsClient to perform the transcription
      console.log('Using ElevenLabsClient to transcribe audio...');
      const client = new ElevenLabsClient({ apiKey: elevenlabsApiKey });

      // Create a read stream for the audio file
      const fileStream = fs.createReadStream(audioPath);

      // Call the speechToText.convert method
      const directData = await client.speechToText.convert({
        file: fileStream,
        model_id: 'scribe_v1'
      });

      console.log("ElevenLabsClient transcription succeeded!");

      // Process the response
      if (!directData || !directData.text || !directData.words || directData.words.length === 0) {
        throw new Error('Invalid response from ElevenLabs API call');
      }

      // Process the transcription response
      const processedWords = processTranscriptionResponse(directData);

      // Skip color analysis - user requested removal
      console.log('Skipping color analysis as requested');
      console.log(`Transcribed into ${processedWords.length} words (all white)`);
      return processedWords;

    } catch (error) {
      console.error(`Transcription attempt ${attempt} failed with error: ${error.message}`);
      console.error(error.stack);

      if (attempt < MAX_RETRIES) {
        console.log(`Waiting ${RETRY_DELAY / 1000} seconds before retry...`);
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
      } else {
        console.warn('All transcription attempts failed, using fallback method');
        // Get the script text from the audio file name
        const audioFileName = path.basename(audioPath);
        const scriptText = audioFileName.includes('script') ?
          fs.existsSync(path.join(path.dirname(audioPath), '..', 'transcriptions', 'script_text.txt')) ?
            fs.readFileSync(path.join(path.dirname(audioPath), '..', 'transcriptions', 'script_text.txt'), 'utf8') :
            'Script text not available' :
          'Audio content';

        return await createFallbackWordTimings(audioPath, scriptText, channelStyle);
      }
    }
  }
}