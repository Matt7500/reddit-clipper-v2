export interface ChannelProfile {
  id: string;
  user_id: string;
  name: string;
  nickname?: string;
  image_url: string | null;
  font: string;
  font_url?: string;
  voice_id?: string;
  style?: 'single' | 'grouped';
  has_background_music?: boolean;
  background_music_volume?: number;
  background_video_type?: 'gameplay' | 'satisfying';
  hook_animation_type?: 'fall' | 'float';
  pitch_up?: boolean;

  subtitle_size?: number;
  stroke_size?: number;

  platform?: string;
  language?: string;

  created_at: string;
  updated_at: string;
}
