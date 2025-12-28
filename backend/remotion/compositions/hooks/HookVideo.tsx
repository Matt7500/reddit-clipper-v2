import { useCurrentFrame, interpolate, Easing, Audio, useVideoConfig, OffthreadVideo } from 'remotion';
import React from 'react';

// Replace Google Fonts loading with a constant
const fontFamily = 'Roboto';

// Local asset utility function
const getLocalAssetUrl = (path: string) => {
  // In Remotion, we can use absolute URLs to the local server
  // The server is running on port 3000 (or whatever PORT env var is)
  // But for static assets served via express.static, we can just use the relative path
  // if the Remotion player is served from the same origin.
  // However, Remotion Studio runs on a different port, so we might need the full URL.
  // For now, let's try relative paths which should work if the studio proxies or if we are rendering via Node.
  // If running in Remotion Studio, we might need http://localhost:3000/
  return `http://localhost:3000/${path}`;
};

interface Props {
  channelName?: string;
  channelImage?: string;
  hookText?: string;
  audioUrl?: string;
  audioDurationInSeconds?: number;
  // Add asset URLs props
  assetUrls?: {
    badge?: string;
    bubble?: string;
    share?: string;
  };
}

// Helper function to get asset URL or fallback to local asset
const getAssetUrl = (assetUrls: any, key: string, localAssets: any, fallbackKey: string) => {
  if (assetUrls && assetUrls[key]) {
    return assetUrls[key];
  }
  return localAssets[fallbackKey];
};

// Helper function to get video URL
const getVideoUrl = (assetUrls: any, index: number, localAssets: any) => {
  if (assetUrls && assetUrls.videos && assetUrls.videos[`video${index}`]) {
    return assetUrls.videos[`video${index}`];
  }
  return localAssets.videos[`video${index}`];
};

// VideoComponent without frame preloading
const VideoComponent: React.FC<{
  src: string;
  style: React.CSSProperties;
  alt?: string;
}> = ({ src, style, alt = 'Video' }) => {
  // Use OffthreadVideo directly without frame preloading
  return (
    <OffthreadVideo
      src={src}
      style={style}
      className="remotion-video"
      muted
      toneMapped={false} // Disable tone mapping for better performance
      pauseWhenBuffering={true} // Pause when buffering (will be default in Remotion 5.0)
    />
  );
};

export const HookVideo: React.FC<Props> = ({
  channelImage,
  channelName,
  hookText,
  audioUrl,
  audioDurationInSeconds = 3,
  assetUrls = {},
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  // Create local asset paths
  const localAssets = React.useMemo(() => ({
    robotoFont: getLocalAssetUrl('assets/fonts/Roboto-Bold.ttf'),
    verificationBadge: getLocalAssetUrl('assets/images/badge.png'),
    bubble: getLocalAssetUrl('assets/images/bubble.svg'),
    share: getLocalAssetUrl('assets/images/share.svg'),
    videos: {
      video1: getLocalAssetUrl('assets/videos/1.mp4'),
      video2: getLocalAssetUrl('assets/videos/2.mp4'),
      video3: getLocalAssetUrl('assets/videos/3.mp4'),
      video4: getLocalAssetUrl('assets/videos/4.mp4'),
      video5: getLocalAssetUrl('assets/videos/5.mp4'),
      video6: getLocalAssetUrl('assets/videos/6.mp4'),
    }
  }), []);

  // Load the Roboto font when the component mounts
  React.useEffect(() => {
    const customFontFace = new FontFace('Roboto', `url(${localAssets.robotoFont})`);
    customFontFace.load().then((loadedFace) => {
      (document.fonts as any).add(loadedFace);
      console.log('Roboto font loaded');
    }).catch((error) => {
      console.error('Error loading Roboto font:', error);
    });
  }, []);

  // Choose a random video based on the hook text (deterministic)
  const getVideoIndex = () => {
    if (!hookText) return 1;

    // Use the first character of the hook text to determine the video
    const charCode = hookText.charCodeAt(0);
    return (charCode % 6) + 1;
  };

  const videoIndex = getVideoIndex();

  // Get video URL based on the index
  let videoSrc = getVideoUrl(assetUrls, videoIndex, localAssets);

  // Get other asset URLs
  const badgeUrl = getAssetUrl(assetUrls, 'badge', localAssets, 'verificationBadge');
  const bubbleUrl = getAssetUrl(assetUrls, 'bubble', localAssets, 'bubble');
  const shareUrl = getAssetUrl(assetUrls, 'share', localAssets, 'share');

  // Timing calculations
  const audioFrames = Math.ceil(audioDurationInSeconds * fps);

  // Default animation durations
  const defaultGrowthFrames = 12;
  const defaultFallingDuration = 15;

  // Calculate frames dynamically to ensure they fit within audioFrames
  // We need: 0 < growthEndFrame < startFallingFrame < audioFrames

  let growthEndFrame = defaultGrowthFrames;
  let startFallingFrame = audioFrames - defaultFallingDuration;

  // 1. Handle overlap or short duration
  if (startFallingFrame <= growthEndFrame) {
    // If video is too short, split the available time
    if (audioFrames > 2) {
      growthEndFrame = Math.floor(audioFrames / 2);
      startFallingFrame = growthEndFrame + 1;
    } else {
      // Extremely short video (<= 2 frames), disable animations effectively
      growthEndFrame = 0;
      startFallingFrame = audioFrames;
    }
  }

  // 2. Ensure startFallingFrame is valid relative to audioFrames
  if (startFallingFrame >= audioFrames) {
    startFallingFrame = Math.max(0, audioFrames - 1);
  }

  // 3. Ensure growthEndFrame is valid relative to startFallingFrame
  if (growthEndFrame >= startFallingFrame) {
    growthEndFrame = Math.max(0, startFallingFrame - 1);
  }

  // 4. Ensure growthEndFrame is at least 1 if possible, to avoid [0, 0, ...]
  if (growthEndFrame === 0 && startFallingFrame > 1) {
    growthEndFrame = 1;
  }

  // Calculate actual fall duration for blur
  const actualFallDuration = audioFrames - startFallingFrame;
  const blurPeakFrame = startFallingFrame + (actualFallDuration * 0.5);

  // Initial quick scale
  // Ensure strict monotonicity for input range: [0, growthEndFrame, startFallingFrame]
  const scaleInputRange = [0, growthEndFrame, startFallingFrame];
  const uniqueScaleInputRange = [...new Set(scaleInputRange)].sort((a, b) => a - b);

  let scale;
  if (uniqueScaleInputRange.length < 3) {
    scale = 1;
  } else {
    scale = interpolate(
      frame,
      uniqueScaleInputRange,
      [0.7, 1, 1.08],
      {
        extrapolateRight: 'clamp',
        easing: (t) => {
          if (frame <= growthEndFrame) {
            return Easing.bezier(0.8, 0, 0.2, 1)(t);
          }
          return t;
        }
      }
    );
  }

  // Falling and rotating animation starts 15 frames before audio ends
  const yOffset = frame >= startFallingFrame ? interpolate(
    frame,
    [startFallingFrame, audioFrames],
    [0, 1285],
    {
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.87, 0, 0.13, 1)
    }
  ) : 0;

  const rotation = frame >= startFallingFrame ? interpolate(
    frame,
    [startFallingFrame, audioFrames],
    [0, 30],
    {
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.87, 0, 0.13, 1)
    }
  ) : 0;

  // Dynamic blur based on movement speed
  const blurInputRange = [startFallingFrame, blurPeakFrame, audioFrames];
  const uniqueBlurInputRange = [...new Set(blurInputRange)].sort((a, b) => a - b);

  let blurAmount = 0;
  if (frame >= startFallingFrame && uniqueBlurInputRange.length >= 2) {
    const blurOutputRange = uniqueBlurInputRange.length === 3 ? [0, 5, 0] : [0, 0];

    blurAmount = interpolate(
      frame,
      uniqueBlurInputRange,
      blurOutputRange,
      {
        extrapolateRight: 'clamp',
        easing: Easing.bezier(0.87, 0, 0.13, 1)
      }
    );
  }

  const containerStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    width: '100%',
  };

  const cardStyle: React.CSSProperties = {
    width: 800,
    minHeight: 275,
    borderRadius: 50,
    backgroundColor: '#ffffff',
    transform: `
      translateY(${yOffset}px)
      rotate(${rotation}deg)
      scale(${scale})
    `,
    filter: `blur(${blurAmount}px)`,
    position: 'relative',
    padding: '10px 15px',
    border: '1px solid #000000',
    boxShadow: '10px 10px 10px rgba(0, 0, 0, 0.5)',
    display: 'flex',
    flexDirection: 'column',
  };

  const headerStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '15px',
  };

  const titleContainerStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    marginTop: '10px',
  };

  const channelNameStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
  };

  const gifContainerStyle: React.CSSProperties = {
    display: 'flex',
    gap: '2px',
    alignItems: 'center',
    marginTop: '-5px',
  };

  const gifStyle: React.CSSProperties = {
    height: '45px',
    width: 'auto',
    objectFit: 'contain',
  };

  const profileImageStyle: React.CSSProperties = {
    width: '116px',
    height: '116px',
    borderRadius: '50%',
    backgroundColor: channelImage ? 'transparent' : '#FF4500',
    backgroundImage: channelImage ? `url(${channelImage})` : 'none',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    flexShrink: 0,
  };

  const titleStyle: React.CSSProperties = {
    fontSize: '40px',
    fontWeight: 700,
    color: '#1a1a1a',
    margin: 0,
    fontFamily,
  };

  const postTitleStyle: React.CSSProperties = {
    fontSize: '45px',
    color: '#1a1a1a',
    margin: '3px 0 0 6px',
    fontFamily,
    width: '95%',
    lineHeight: '0.9',
    flex: '1',
    overflow: 'visible',
  };

  const badgeStyle: React.CSSProperties = {
    height: '40px',
    width: 'auto',
    objectFit: 'contain',
  };

  const heartContainerStyle: React.CSSProperties = {
    position: 'relative',
    marginTop: 'auto',
    paddingTop: '10px',
    bottom: '10px',
    left: '20px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  };

  const iconContainerStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
  };

  const iconGroupStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  };

  const heartIconStyle: React.CSSProperties = {
    height: '40px',
    width: '40px',
    stroke: '#888888',
    strokeWidth: '2',
    fill: 'none',
  };

  const bubbleIconStyle: React.CSSProperties = {
    height: '40px',
    width: '40px',
    filter: 'invert(55%) sepia(0%) saturate(636%) hue-rotate(155deg) brightness(94%) contrast(89%)',
  };

  const shareIconStyle: React.CSSProperties = {
    height: '40px',
    width: '40px',
    filter: 'invert(55%) sepia(0%) saturate(636%) hue-rotate(155deg) brightness(94%) contrast(89%)',
  };

  const counterStyle: React.CSSProperties = {
    fontSize: '28px',
    fontFamily,
    color: '#888888',
    fontWeight: '500',
  };

  const shareTextStyle: React.CSSProperties = {
    fontSize: '28px',
    fontFamily,
    color: '#888888',
    fontWeight: '500',
  };

  const shareContainerStyle: React.CSSProperties = {
    position: 'relative',
    marginTop: 'auto',
    paddingTop: '10px',
    bottom: '10px',
    right: '100px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    marginLeft: 'auto',
  };

  return (
    <div style={containerStyle}>
      <div style={cardStyle}>
        <div style={headerStyle}>
          <div style={profileImageStyle} />
          <div style={titleContainerStyle}>
            <div style={channelNameStyle}>
              <h1 style={titleStyle}>{channelName}</h1>
              <img src={badgeUrl} style={badgeStyle} alt="Verified" />
            </div>
            <div style={gifContainerStyle}>
              {[1, 2, 3, 4, 5, 6].map(idx => (
                <VideoComponent
                  key={idx}
                  src={getVideoUrl(assetUrls, idx, localAssets)}
                  style={gifStyle}
                  alt={`Video ${idx}`}
                />
              ))}
            </div>
          </div>
        </div>
        <h2 style={postTitleStyle}>
          {hookText}
        </h2>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto', paddingTop: '10px' }}>
          <div style={heartContainerStyle}>
            <div style={iconContainerStyle}>
              <div style={iconGroupStyle}>
                <svg
                  viewBox="0 0 24 24"
                  style={heartIconStyle}
                >
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                </svg>
                <span style={counterStyle}>99+</span>
              </div>
              <div style={iconGroupStyle}>
                <img src={bubbleUrl} style={bubbleIconStyle} alt="Comments" />
                <span style={counterStyle}>99+</span>
              </div>
            </div>
          </div>
          <div style={shareContainerStyle}>
            <div style={iconGroupStyle}>
              <img src={shareUrl} style={shareIconStyle} alt="Share" />
              <span style={shareTextStyle}>Share</span>
            </div>
          </div>
        </div>
      </div>
      {audioUrl && <Audio src={audioUrl} />}
    </div>
  );
};