import { Input } from "@/components/ui/input";
import { Video } from "lucide-react";

interface VideoSettingsProps {
    customVideoPath: string;
    isSaving: boolean;
    onCustomVideoPathChange: (value: string) => void;
}

export const VideoSettings = ({
    customVideoPath,
    isSaving,
    onCustomVideoPathChange,
}: VideoSettingsProps) => {
    return (
        <div className="space-y-4 p-4 rounded-lg bg-[#2A2A2A] border border-white/10">
            <div className="flex items-center gap-2 mb-2">
                <Video className="w-5 h-5 text-orange-400" />
                <h4 className="font-medium text-white">Video Configuration</h4>
            </div>

            <div className="space-y-2">
                <label className="text-sm text-muted-foreground">Custom Background Video Folder Path</label>
                <Input
                    type="text"
                    value={customVideoPath}
                    onChange={(e) => onCustomVideoPathChange(e.target.value)}
                    className="bg-[#222222] border-[#3A3A3A]"
                    placeholder="C:\Users\Username\Videos\Backgrounds"
                    disabled={isSaving}
                />
                <p className="text-xs text-muted-foreground">
                    Absolute path to a local folder containing .mp4 files. If provided, videos will be randomly selected from this folder.
                </p>
            </div>
        </div>
    );
};
