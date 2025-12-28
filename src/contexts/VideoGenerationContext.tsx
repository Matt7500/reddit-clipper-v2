import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { VideoGenerationData, VideoStatus } from '@/types/video';
import { getCacheItem, setCacheItem } from '@/utils/cache';

interface VideoGenerationContextType {
  videos: VideoGenerationData[];
  currentVideo: VideoGenerationData | null;
  loading: boolean;
  error: string | null;
  createVideo: (data: Pick<VideoGenerationData, 'channel_id' | 'hook_text' | 'script_text'>) => Promise<VideoGenerationData>;
  updateVideoStatus: (id: string, status: VideoStatus, error?: string) => Promise<void>;
  updateVideoAudio: (
    id: string,
    hookAudioUrl: string,
    hookAudioDuration: number,
    scriptAudioUrl: string,
    scriptAudioDuration: number
  ) => Promise<void>;
  updateVideoUrl: (id: string, videoUrl: string) => Promise<void>;
  deleteVideo: (id: string) => Promise<void>;
  getVideo: (id: string) => Promise<VideoGenerationData | null>;
  setCurrentVideo: (video: VideoGenerationData | null) => void;
  refreshVideos: () => Promise<void>;
}

const VIDEOS_CACHE_KEY = 'video_generation';

const VideoGenerationContext = createContext<VideoGenerationContextType>({
  videos: [],
  currentVideo: null,
  loading: true,
  error: null,
  createVideo: async () => { throw new Error('Not implemented') },
  updateVideoStatus: async () => { throw new Error('Not implemented') },
  updateVideoAudio: async () => { throw new Error('Not implemented') },
  updateVideoUrl: async () => { throw new Error('Not implemented') },
  deleteVideo: async () => { throw new Error('Not implemented') },
  getVideo: async () => { throw new Error('Not implemented') },
  setCurrentVideo: () => { throw new Error('Not implemented') },
  refreshVideos: async () => { throw new Error('Not implemented') },
});

export const useVideoGeneration = () => useContext(VideoGenerationContext);

export const VideoGenerationProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const [videos, setVideos] = useState<VideoGenerationData[]>([]);
  const [currentVideo, setCurrentVideo] = useState<VideoGenerationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchVideosFromLocal = async (userId: string) => {
    const response = await fetch(`/api/video-generation?userId=${userId}`);
    if (!response.ok) {
      throw new Error('Failed to fetch videos');
    }
    const data = await response.json();
    return data;
  };

  useEffect(() => {
    const loadVideos = async () => {
      if (!user) {
        setVideos([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        // First try to load from browser cache
        const cachedVideos = getCacheItem<VideoGenerationData[]>(VIDEOS_CACHE_KEY, user.id);

        if (cachedVideos) {
          console.log('Loading videos from browser cache');
          setVideos(cachedVideos);
          setLoading(false);

          // Update from API in the background
          fetchVideosFromLocal(user.id)
            .then(freshVideos => {
              setVideos(freshVideos);
              setCacheItem(VIDEOS_CACHE_KEY, freshVideos, user.id);
            })
            .catch(err => {
              console.error('Background videos fetch error:', err);
            });

          return;
        }

        // If no cache, fetch from API
        const freshVideos = await fetchVideosFromLocal(user.id);
        setVideos(freshVideos);
        setCacheItem(VIDEOS_CACHE_KEY, freshVideos, user.id);
      } catch (err) {
        console.error('Error loading videos:', err);
        setError(err instanceof Error ? err.message : 'Unknown error loading videos');
      }

      setLoading(false);
    };

    loadVideos();
  }, [user]);

  const createVideo = async (data: Pick<VideoGenerationData, 'channel_id' | 'hook_text' | 'script_text'>) => {
    if (!user) {
      throw new Error('Cannot create video: User not logged in');
    }

    setLoading(true);
    setError(null);

    try {
      // Fetch channel info from local API
      const channelsRes = await fetch(`/api/channel-profiles/${user.id}`);
      if (!channelsRes.ok) throw new Error('Failed to fetch channels');
      const channelsData = await channelsRes.json();
      const channels = channelsData.profiles || [];
      const channel = channels.find((c: any) => c.id === data.channel_id);

      if (!channel) {
        throw new Error('Channel not found');
      }

      const newVideoData = {
        id: crypto.randomUUID(),
        user_id: user.id,
        channel_id: data.channel_id,
        hook_text: data.hook_text,
        script_text: data.script_text,
        status: 'draft' as VideoStatus,
        channel_name: channel.name,
        channel_nickname: channel.nickname,
        channel_image_url: channel.image_url,
        created_at: new Date().toISOString(),
      };

      const res = await fetch('/api/video-generation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, videoData: newVideoData })
      });

      if (!res.ok) throw new Error('Failed to create video record');
      const savedVideo = await res.json();

      const updatedVideos = [savedVideo, ...videos];
      setVideos(updatedVideos);
      setCacheItem(VIDEOS_CACHE_KEY, updatedVideos, user.id);
      setCurrentVideo(savedVideo);

      return savedVideo;
    } catch (err) {
      console.error('Error creating video:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateVideoStatus = async (id: string, status: VideoStatus, error?: string) => {
    if (!user) {
      throw new Error('Cannot update video: User not logged in');
    }

    try {
      const updateData = {
        id,
        status,
        error_message: error,
        updated_at: new Date().toISOString(),
      };

      const res = await fetch('/api/video-generation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, videoData: updateData })
      });

      if (!res.ok) throw new Error('Failed to update video status');

      const updatedVideos = videos.map(v =>
        v.id === id ? { ...v, status, error_message: error } : v
      );
      setVideos(updatedVideos);
      setCacheItem(VIDEOS_CACHE_KEY, updatedVideos, user.id);

      if (currentVideo?.id === id) {
        setCurrentVideo(updatedVideos.find(v => v.id === id) || null);
      }
    } catch (err) {
      console.error('Error updating video status:', err);
      throw err;
    }
  };

  const updateVideoAudio = async (
    id: string,
    hookAudioUrl: string,
    hookAudioDuration: number,
    scriptAudioUrl: string,
    scriptAudioDuration: number
  ) => {
    if (!user) {
      throw new Error('Cannot update video: User not logged in');
    }

    try {
      const updateData = {
        id,
        hook_audio_url: hookAudioUrl,
        hook_audio_duration: hookAudioDuration,
        script_audio_url: scriptAudioUrl,
        script_audio_duration: scriptAudioDuration,
        status: 'audio_complete' as VideoStatus,
        updated_at: new Date().toISOString(),
      };

      const res = await fetch('/api/video-generation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, videoData: updateData })
      });

      if (!res.ok) throw new Error('Failed to update video audio');

      const updatedVideos = videos.map(v =>
        v.id === id ? {
          ...v,
          hook_audio_url: hookAudioUrl,
          hook_audio_duration: hookAudioDuration,
          script_audio_url: scriptAudioUrl,
          script_audio_duration: scriptAudioDuration,
          status: 'audio_complete',
        } : v
      );
      setVideos(updatedVideos);
      setCacheItem(VIDEOS_CACHE_KEY, updatedVideos, user.id);

      if (currentVideo?.id === id) {
        setCurrentVideo(updatedVideos.find(v => v.id === id) || null);
      }
    } catch (err) {
      console.error('Error updating video audio:', err);
      throw err;
    }
  };

  const updateVideoUrl = async (id: string, videoUrl: string) => {
    if (!user) {
      throw new Error('Cannot update video: User not logged in');
    }

    try {
      const updateData = {
        id,
        video_url: videoUrl,
        status: 'video_complete' as VideoStatus,
        updated_at: new Date().toISOString(),
      };

      const res = await fetch('/api/video-generation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, videoData: updateData })
      });

      if (!res.ok) throw new Error('Failed to update video URL');

      const updatedVideos = videos.map(v =>
        v.id === id ? { ...v, video_url: videoUrl, status: 'video_complete' } : v
      );
      setVideos(updatedVideos);
      setCacheItem(VIDEOS_CACHE_KEY, updatedVideos, user.id);

      if (currentVideo?.id === id) {
        setCurrentVideo(updatedVideos.find(v => v.id === id) || null);
      }
    } catch (err) {
      console.error('Error updating video URL:', err);
      throw err;
    }
  };

  const deleteVideo = async (id: string) => {
    if (!user) {
      throw new Error('Cannot delete video: User not logged in');
    }

    try {
      const res = await fetch(`/api/video-generation?userId=${user.id}&videoId=${id}`, {
        method: 'DELETE'
      });

      if (!res.ok) throw new Error('Failed to delete video');

      const updatedVideos = videos.filter(v => v.id !== id);
      setVideos(updatedVideos);
      setCacheItem(VIDEOS_CACHE_KEY, updatedVideos, user.id);

      if (currentVideo?.id === id) {
        setCurrentVideo(null);
      }
    } catch (err) {
      console.error('Error deleting video:', err);
      throw err;
    }
  };

  const getVideo = async (id: string): Promise<VideoGenerationData | null> => {
    // First check current videos array
    const cachedVideo = videos.find(v => v.id === id);
    if (cachedVideo) return cachedVideo;

    // If not found, fetch all videos (since we don't have a single get endpoint yet) and find it
    // This is a bit inefficient but works for local JSON
    try {
      if (!user) return null;
      const freshVideos = await fetchVideosFromLocal(user.id);
      const video = freshVideos.find((v: VideoGenerationData) => v.id === id);
      return video || null;
    } catch (err) {
      console.error('Error fetching video:', err);
      return null;
    }
  };

  const refreshVideos = async () => {
    if (!user) return;

    setLoading(true);
    setError(null);

    try {
      const freshVideos = await fetchVideosFromLocal(user.id);
      setVideos(freshVideos);
      setCacheItem(VIDEOS_CACHE_KEY, freshVideos, user.id);
    } catch (err) {
      console.error('Error refreshing videos:', err);
      setError(err instanceof Error ? err.message : 'Unknown error refreshing videos');
    }

    setLoading(false);
  };

  return (
    <VideoGenerationContext.Provider
      value={{
        videos,
        currentVideo,
        loading,
        error,
        createVideo,
        updateVideoStatus,
        updateVideoAudio,
        updateVideoUrl,
        deleteVideo,
        getVideo,
        setCurrentVideo,
        refreshVideos,
      }}
    >
      {children}
    </VideoGenerationContext.Provider>
  );
};