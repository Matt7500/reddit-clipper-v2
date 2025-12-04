import { idbCache } from './idb';

export interface CacheOptions {
  skipBrowser?: boolean;
  skipServer?: boolean;
  skipDatabase?: boolean;
}

class CacheService {
  private readonly API_URL = import.meta.env.VITE_API_URL || '';

  // Settings Cache Methods
  async getSettings<T>(userId: string, options: CacheOptions = {}): Promise<T | null> {
    // Try browser cache first (IndexedDB)
    if (!options.skipBrowser) {
      const browserCache = await idbCache.get<T>('settings', 'user_settings', userId);
      if (browserCache) {
        console.log('Retrieved settings from browser cache');
        return browserCache;
      }
    }

    // Try local server storage
    if (!options.skipDatabase) {
      try {
        const response = await fetch(`${this.API_URL}/api/user-settings/${userId}`);

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const settings = await response.json() as T;
        console.log('Retrieved settings from local server storage');

        // Update browser cache
        if (!options.skipBrowser) {
          await idbCache.set('settings', 'user_settings', settings, userId);
        }

        return settings;
      } catch (error) {
        console.error('Error fetching from local storage:', error);
      }
    }

    return null;
  }

  async saveSettings<T>(userId: string, settings: T, options: CacheOptions = {}): Promise<void> {
    // Update browser cache
    if (!options.skipBrowser) {
      await idbCache.set('settings', 'user_settings', settings, userId);
    }

    // Update local server storage
    if (!options.skipDatabase) {
      try {
        const response = await fetch(`${this.API_URL}/api/save-user-settings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, ...settings })
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
      } catch (error) {
        console.error('Error saving to local storage:', error);
        throw error;
      }
    }
  }

  async clearSettings(userId: string, options: CacheOptions = {}): Promise<void> {
    if (!options.skipBrowser) {
      await idbCache.delete('settings', 'user_settings', userId);
    }
  }

  // Channel Profiles Cache Methods
  async getProfiles<T>(userId: string, options: CacheOptions = {}): Promise<T[] | null> {
    // Try browser cache first
    if (!options.skipBrowser) {
      const browserCache = await idbCache.get<T[]>('profiles', 'channel_profiles', userId);
      if (browserCache) {
        console.log('Retrieved profiles from browser cache');
        return browserCache;
      }
    }

    // Try local server storage
    if (!options.skipDatabase) {
      try {
        const response = await fetch(`${this.API_URL}/api/channel-profiles/${userId}`);

        if (!response.ok) {
          if (response.status === 404) {
            return [];
          }
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        const profiles = data.profiles as T[];

        console.log('Retrieved profiles from local server storage');

        // Update browser cache
        if (!options.skipBrowser) {
          await idbCache.set('profiles', 'channel_profiles', profiles, userId);
        }

        return profiles;
      } catch (error) {
        console.error('Error fetching from local storage:', error);
      }
    }

    return null;
  }

  async saveProfiles<T>(userId: string, profiles: T[], options: CacheOptions = {}): Promise<void> {
    // Update browser cache
    if (!options.skipBrowser) {
      await idbCache.set('profiles', 'channel_profiles', profiles, userId);
    }

    // Update local server storage
    if (!options.skipDatabase) {
      try {
        console.log(`Saving ${profiles.length} profiles to local storage`);

        const response = await fetch(`${this.API_URL}/api/save-channel-profiles`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, profiles })
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        console.log('Successfully saved profiles to local storage');
      } catch (error) {
        console.error('Error saving to local storage:', error);
        throw error;
      }
    }
  }

  async clearProfiles(userId: string, options: CacheOptions = {}): Promise<void> {
    if (!options.skipBrowser) {
      await idbCache.delete('profiles', 'channel_profiles', userId);
    }
  }
}

export const cacheService = new CacheService();