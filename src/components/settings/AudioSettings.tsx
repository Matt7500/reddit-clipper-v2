import { Music } from "lucide-react";
import { Slider } from "@/components/ui/slider";

interface AudioSettingsProps {
    audioSpeedPitch: number;
    onAudioSpeedPitchChange: (value: number) => void;
}

export const AudioSettings = ({
    audioSpeedPitch,
    onAudioSpeedPitchChange,
}: AudioSettingsProps) => {
    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h1 className="font-medium text-white flex items-center gap-2 text-xl">
                    <Music className="w-5 h-5 text-primary" />
                    Audio Settings
                </h1>
            </div>
            <div className="space-y-6">
                <div className="space-y-4 p-4 rounded-lg bg-[#2A2A2A] border border-white/10">
                    <div className="flex items-center justify-between">
                        <div>
                            <h4 className="font-medium text-white mb-1">Speed & Pitch</h4>
                            <p className="text-sm text-muted-foreground">
                                Adjust audio speed and pitch together (affects both hook and script)
                            </p>
                        </div>
                        <div className="text-primary font-semibold text-lg min-w-[60px] text-right">
                            {audioSpeedPitch.toFixed(2)}x
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Slider
                            min={0.8}
                            max={1.5}
                            step={0.01}
                            value={[audioSpeedPitch]}
                            onValueChange={(values) => onAudioSpeedPitchChange(values[0])}
                            className="w-full"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                            <span>0.8x (Slower)</span>
                            <span>1.0x (Normal)</span>
                            <span>1.5x (Faster)</span>
                        </div>
                    </div>

                    <p className="text-xs text-muted-foreground mt-2">
                        Speed and pitch are linked (Premiere Pro style). Higher speeds = higher pitch, lower speeds = lower pitch.
                    </p>
                </div>
            </div>
        </div>
    );
};
