import { supabase } from '@/integrations/supabase/client';
import { Video, VideoSort, VideoPagination } from '@/types/video';

export const videoService = {
  async uploadVideo(file: File, metadata: Omit<Video, 'id' | 'user_id' | 'created_at' | 'views' | 'video_url' | 'thumbnail_url'>) {
    try {
      // Upload video file
      const videoFileName = `${Date.now()}-${file.name}`;
      const { data: videoData, error: videoError } = await supabase.storage
        .from('videos')
        .upload(videoFileName, file);

      if (videoError) throw videoError;

      // Get video URL
      const { data: { publicUrl: videoUrl } } = supabase.storage
        .from('videos')
        .getPublicUrl(videoFileName);

      // Generate thumbnail (you'll need to implement this)
      const thumbnailFileName = `${Date.now()}-thumbnail.jpg`;
      // ... thumbnail generation logic ...

      // Insert video metadata
      const { data, error } = await supabase
        .from('videos')
        .insert({
          ...metadata,
          video_url: videoUrl,
          thumbnail_url: '', // Add thumbnail URL once generated
          views: 0
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error uploading video:', error);
      throw error;
    }
  },

  async getVideos(userId: string, pagination: VideoPagination, sort?: VideoSort) {
    try {
      // Fetch videos from local backend
      const response = await fetch(`http://localhost:3000/api/videos?userId=${userId}`);
      if (!response.ok) {
        throw new Error('Failed to fetch videos');
      }

      const responseData = await response.json();

      let data: Video[] = [];

      // Handle both array (local backend) and object (Supabase-like) responses
      if (Array.isArray(responseData)) {
        data = responseData;
      } else if (responseData && responseData.data) {
        data = responseData.data;
      }

      // Apply client-side pagination and sorting if needed
      // (The backend currently returns all videos sorted by date, but we can refine this)
      let processedData = [...data];

      // Apply sorting if provided (though backend does default date sort)
      if (sort) {
        processedData.sort((a, b) => {
          const valA = a[sort.column];
          const valB = b[sort.column];

          // Handle undefined values safely
          if (valA === undefined && valB === undefined) return 0;
          if (valA === undefined) return 1;
          if (valB === undefined) return -1;

          if (sort.ascending) {
            return valA > valB ? 1 : -1;
          } else {
            return valA < valB ? 1 : -1;
          }
        });
      }

      // Apply pagination
      const from = pagination.page * pagination.pageSize;
      const to = from + pagination.pageSize;
      const paginatedData = processedData.slice(from, to);

      return { data: paginatedData, count: processedData.length };
    } catch (error) {
      console.error('Error fetching videos:', error);
      throw error;
    }
  },

  async deleteVideo(videoId: string) {
    try {
      const response = await fetch(`http://localhost:3000/api/videos/${videoId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete video');
      }
    } catch (error) {
      console.error('Error deleting video:', error);
      throw error;
    }
  },

  async incrementViews(videoId: string) {
    // No-op for local storage for now
    console.log('Increment views for:', videoId);
  }
};