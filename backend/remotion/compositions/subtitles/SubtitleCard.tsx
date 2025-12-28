import { useCurrentFrame, interpolate, Easing, staticFile } from 'remotion';
import React, { useEffect } from 'react';

interface Props {
  text: string;
  startFrame: number;
  duration: number;
  color?: string;
  font?: string;
  fontUrl?: string;
  subtitle_size?: number;
  stroke_size?: number;
}

const colorMap: Record<string, string> = {
  white: '#ffffff',
  yellow: '#ffff00',
  red: '#ff0000',
  green: '#00ff00',
  purple: '#ff00ff'
};

export const SubtitleCard: React.FC<Props> = ({
  text,
  startFrame,
  duration,
  color = 'white',
  font = 'Jellee',
  fontUrl,
  subtitle_size = 64,
  stroke_size = 8
}) => {
  const frame = useCurrentFrame();
  const relativeFrame = frame - startFrame;

  // Load fonts from local public directory
  useEffect(() => {
    const loadFont = async (fontName: string, fontPath: string) => {
      try {
        const fontFace = new FontFace(fontName, `url(${staticFile(fontPath)})`);
        const loadedFace = await fontFace.load();
        (document.fonts as any).add(loadedFace);
        console.log(`${fontName} font loaded successfully`);
      } catch (error) {
        console.error(`Error loading ${fontName} font:`, error);
      }
    };

    // Load default fonts
    loadFont('Jellee', 'fonts/Jellee-Roman.ttf');
    loadFont('Roboto', 'fonts/Roboto-Bold.ttf');
    loadFont('Mont', 'fonts/Mont-HeavyDEMO.ttf');
  }, []);

  // Load custom font if provided
  useEffect(() => {
    if (font && fontUrl) {
      const customFontFace = new FontFace(font, `url(${fontUrl})`);
      customFontFace.load().then((loadedFace) => {
        (document.fonts as any).add(loadedFace);
      }).catch((error) => {
        console.error(`Error loading font ${font}:`, error);
      });
    }
  }, [font, fontUrl]);

  // Pop animation timing
  const popInDuration = 6; // frames

  const scale = interpolate(
    relativeFrame,
    [0, popInDuration / 2, popInDuration],
    [0.95, 1.05, 1],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    }
  );

  // Only show if within the duration window
  if (relativeFrame < 0 || relativeFrame >= duration) {
    return null;
  }

  // Get the color - support both named colors and hex codes
  const getTextColor = (colorValue: string): string => {
    // If it's already a hex code, use it directly
    if (colorValue.startsWith('#')) {
      return colorValue;
    }
    // Otherwise look it up in the color map
    return colorMap[colorValue] || '#ffffff';
  };

  const textColor = getTextColor(color);

  return (
    <div style={{
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '100%',
      textAlign: 'center',
    }}>
      {/* Stroke layer (rendered behind) */}
      <h1 style={{
        fontFamily: font,
        fontSize: `${subtitle_size}px`,
        fontWeight: 700,
        color: '#000000',
        margin: 0,
        WebkitTextStroke: `${stroke_size}px black`,
        position: 'absolute',
        width: '100%',
        top: '50%',
        left: '50%',
        transform: `translate(-50%, -50%) scale(${scale})`,
      }}>
        {text}
      </h1>
      {/* Main text layer */}
      <h1 style={{
        fontFamily: font,
        fontSize: `${subtitle_size}px`,
        fontWeight: 700,
        color: textColor,
        margin: 0,
        position: 'relative',
        transform: `scale(${scale})`,
      }}>
        {text}
      </h1>
    </div>
  );
};