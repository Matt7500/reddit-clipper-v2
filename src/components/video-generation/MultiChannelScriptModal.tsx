import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Play, Loader2, ArrowLeft, ArrowRight, CheckCircle2, Check, Sparkles, Wand2 } from "lucide-react";
import type { ChannelProfile } from "@/types/channel";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { useUserSettings } from "@/contexts/UserSettingsContext";
import { useToast } from "@/components/ui/use-toast";
import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { ColorableTextArea } from "@/components/ui/ColorableTextArea";

// Define available models for the dropdown
const OPENROUTER_MODELS = [
  { id: "anthropic/claude-3.7-sonnet:thinking", name: "Claude 3.7 Sonnet (Thinking)" },
  { id: "anthropic/claude-3.7-sonnet:beta", name: "Claude 3.7 Sonnet" },
  { id: "deepseek/deepseek-r1:free", name: "DeepSeek R1" },
  { id: "deepseek/deepseek-chat-v3-0324:free", name: "DeepSeek Chat V3" },
  { id: "google/gemini-2.5-pro-exp-03-25:free", name: "Gemini Pro 2.5" },
  { id: "openai/gpt-4o-2024-11-20", name: "ChatGPT 4o (2024-11-20)" },
  { id: "openai/chatgpt-4o-latest", name: "ChatGPT 4o" },
];

// Default model for generation
const DEFAULT_HOOK_MODEL = "anthropic/claude-3.7-sonnet:thinking";
const DEFAULT_SCRIPT_MODEL = "anthropic/claude-3.7-sonnet:thinking";

interface ChannelScript {
  channelId: string;
  hook: string;
  script: string;
  scriptColors?: Record<number, string>;
  expanded: boolean;
}

interface MultiChannelScriptModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  channels: ChannelProfile[];
  onGenerate: (channelScripts: ChannelScript[]) => void;
  isGenerating: boolean;
}

// Function to clean markdown from text
const cleanMarkdown = (text: string): string => {
  if (!text) return "";

  return text
    .replace(/^#+\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`(.*?)`/g, '$1')
    .replace(/^\s*>\s+/gm, '')
    .replace(/^\s*[\-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '');
};

interface ChannelScriptEditorProps {
  channel: ChannelProfile;
  channelScript: ChannelScript;
  isGeneratingHook: boolean;
  isGeneratingScript: boolean;
  isRefining: boolean;
  isRefiningHook: boolean;
  isRewritingScript: boolean;
  isAnyGenerationActive: boolean;
  onHookChange: (val: string) => void;
  onScriptChange: (val: string, colors?: Record<number, string>) => void;
  onGenerateHook: () => void;
  onRefineHook: () => void;
  onRewriteScript: () => void;
  onGenerateScript: () => void;
  onRefineScript: () => void;
  generationStep: string;
  generationProgress: number;
  generationType: 'hook' | 'script' | null;
}

const ChannelScriptEditor = ({
  channel,
  channelScript,
  isGeneratingHook,
  isGeneratingScript,
  isRefining,
  isRefiningHook,
  isRewritingScript,
  isAnyGenerationActive,
  onHookChange,
  onScriptChange,
  onGenerateHook,
  onRefineHook,
  onRewriteScript,
  onGenerateScript,
  onRefineScript,
  generationStep,
  generationProgress,
  generationType
}: ChannelScriptEditorProps) => {
  const isChannelGenerating = isGeneratingHook || isGeneratingScript;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 mb-4 p-2 bg-white/5 rounded-lg">
        <div className="w-10 h-10 rounded-full overflow-hidden border border-white/10 bg-[#1A1A1A] flex items-center justify-center">
          {channel.image_url ? (
            <img src={channel.image_url} alt={channel.name} className="w-full h-full object-cover" />
          ) : (
            <span className="text-white font-bold text-lg">
              {(channel.nickname || channel.name).charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-lg truncate">{channel.nickname || channel.name}</h3>
        </div>
      </div>

      {isChannelGenerating && (
        <div className="mb-5 space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span className="flex items-center gap-1">
              {generationType === 'hook' ? <Sparkles className="w-3 h-3 text-yellow-500" /> : <Wand2 className="w-3 h-3 text-primary" />}
              {generationStep === 'initializing' && "Starting..."}
              {generationStep === 'generating_hook' && "Generating hook..."}
              {generationStep === 'generating_script' && "Writing script..."}
              {generationStep === 'refining' && "Refining content..."}
              {generationStep === 'finalizing' && "Finalizing..."}
            </span>
            <span>{generationProgress}%</span>
          </div>
          <Progress value={generationProgress} className="h-2" />
        </div>
      )}

      <div className="flex-1 flex flex-col space-y-3 overflow-hidden">
        <div>
          <div className="flex justify-between items-center mb-2">
            <Label className="text-white text-base font-medium">Title/Hook</Label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {channelScript.hook.split(/\s+/).filter(w => w.length > 0).length} words
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 bg-transparent border-yellow-500/30 text-yellow-500 hover:bg-yellow-500/10 hover:text-yellow-400"
                onClick={onGenerateHook}
                disabled={isAnyGenerationActive}
              >
                <Sparkles className="w-3 h-3" />
                Generate Hook
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 bg-transparent border-purple-500/30 text-purple-500 hover:bg-purple-500/10 hover:text-purple-400"
                onClick={onRefineHook}
                disabled={isAnyGenerationActive || !channelScript.hook.trim()}
              >
                {isRefiningHook ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3" />
                )}
                {isRefiningHook ? 'Refining...' : 'Refine Hook'}
              </Button>
            </div>
          </div>
          <Input
            value={channelScript.hook}
            onChange={(e) => onHookChange(e.target.value)}
            placeholder="Enter a catchy hook or title..."
            className="bg-[#333333] border-[#3A3A3A] text-white placeholder:text-muted-foreground focus-visible:ring-primary"
            disabled={isAnyGenerationActive}
          />
        </div>

        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center">
              <Label className="text-white text-base font-medium">Script</Label>
              <span className="text-xs text-muted-foreground ml-2">(~320 words for 1 min)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {channelScript.script.split(/\s+/).filter(w => w.length > 0).length} words
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 bg-transparent border-cyan-500/30 text-cyan-500 hover:bg-cyan-500/10 hover:text-cyan-400"
                onClick={onRewriteScript}
                disabled={isAnyGenerationActive || !channelScript.script.trim()}
              >
                {isRewritingScript ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3" />
                )}
                {isRewritingScript ? 'Rewriting...' : 'Rewrite'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 bg-transparent border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
                onClick={onGenerateScript}
                disabled={isAnyGenerationActive || !channelScript.hook.trim()}
              >
                <Wand2 className="w-3 h-3" />
                Generate Script
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 bg-transparent border-orange-500/30 text-orange-500 hover:bg-orange-500/10 hover:text-orange-400"
                onClick={onRefineScript}
                disabled={isAnyGenerationActive || !channelScript.script.trim()}
              >
                {isRefining ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                {isRefining ? 'Refining...' : 'Refine'}
              </Button>
            </div>
          </div>
          <ColorableTextArea
            value={channelScript.script}
            colors={channelScript.scriptColors}
            onChange={onScriptChange}
            className="flex-1 bg-[#333333] border-[#3A3A3A] text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent p-4 transition-colors"
            disabled={isAnyGenerationActive}
          />
        </div>
      </div>
    </div>
  );
};

export function MultiChannelScriptModal({
  isOpen,
  onOpenChange,
  channels,
  onGenerate,
  isGenerating
}: MultiChannelScriptModalProps) {
  const { settings } = useUserSettings();
  const { user } = useAuth();
  const { toast } = useToast();
  const [channelScripts, setChannelScripts] = useState<ChannelScript[]>(() => {
    // Try to load from local storage first
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('multiChannelScriptDrafts');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          return parsed;
        } catch (e) {
          console.error("Failed to parse saved drafts", e);
        }
      }
    }
    // Fallback to initial channels
    return channels.map(channel => ({
      channelId: channel.id,
      hook: "",
      script: "",
      expanded: true
    }));
  });

  const [activeTab, setActiveTab] = useState<string>(channels.length > 0 ? channels[0].id : "");
  const [completedAnimations, setCompletedAnimations] = useState<Record<string, boolean>>({});
  const [generatingSingleChannel, setGeneratingSingleChannel] = useState<string | null>(null);
  const [generatingScriptFromHook, setGeneratingScriptFromHook] = useState<string | null>(null);
  const [generatingHook, setGeneratingHook] = useState<string | null>(null);
  const [refiningScript, setRefiningScript] = useState<string | null>(null);
  const [refiningHook, setRefiningHook] = useState<string | null>(null);
  const [rewritingScript, setRewritingScript] = useState<string | null>(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStep, setGenerationStep] = useState<'initializing' | 'generating_hook' | 'generating_script' | 'refining' | 'finalizing'>('initializing');
  const [isClosing, setIsClosing] = useState(false);

  // New state for model selection
  const [hookModel, setHookModel] = useState<string>(settings.openrouterModel || DEFAULT_HOOK_MODEL);
  const [scriptModel, setScriptModel] = useState<string>(settings.openrouterModel || DEFAULT_SCRIPT_MODEL);

  // Simple handler for closing the modal
  const handleClose = React.useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  // Handler for back to channels button
  const handleBackToChannels = React.useCallback(() => {
    // Start closing animation
    setIsClosing(true);

    // Wait for animation to complete before actually closing
    setTimeout(() => {
      // Close this modal
      onOpenChange(false);
      setIsClosing(false);
    }, 200); // Match this with the animation duration
  }, [onOpenChange]);

  // Initialize model selections from user settings
  useEffect(() => {
    if (settings.openrouterModel) {
      setHookModel(settings.openrouterModel);
      setScriptModel(settings.openrouterModel);
    } else {
      // If no user settings, ensure we use the default model
      setHookModel(DEFAULT_HOOK_MODEL);
      setScriptModel(DEFAULT_SCRIPT_MODEL);
    }
  }, [settings.openrouterModel]);

  // Sync with channels prop (merge logic) and handle active tab
  useEffect(() => {
    setChannelScripts(prev => {
      // Create a map of existing scripts for easy lookup
      const existingMap = new Map(prev.map(cs => [cs.channelId, cs]));

      // Map current channels to script objects, preserving existing data if available
      const newScripts = channels.map(channel => {
        const existing = existingMap.get(channel.id);
        if (existing) {
          return existing; // Keep existing draft
        }
        return {
          channelId: channel.id,
          hook: "",
          script: "",
          expanded: true
        };
      });

      return newScripts;
    });

    if (channels.length > 0 && !channels.find(c => c.id === activeTab)) {
      setActiveTab(channels[0].id);
    }
  }, [channels]);

  // Save to local storage whenever channelScripts changes
  useEffect(() => {
    if (channelScripts.length > 0) {
      localStorage.setItem('multiChannelScriptDrafts', JSON.stringify(channelScripts));
    }
  }, [channelScripts]);

  // Track content completion and trigger animations
  useEffect(() => {
    const newCompletedAnimations: Record<string, boolean> = {};

    channelScripts.forEach(cs => {
      const wasComplete = completedAnimations[cs.channelId];
      const isComplete = cs.hook.trim() !== "" && cs.script.trim() !== "";

      // Only trigger animation when transitioning from incomplete to complete
      if (!wasComplete && isComplete) {
        newCompletedAnimations[cs.channelId] = true;
      }
    });

    if (Object.keys(newCompletedAnimations).length > 0) {
      // Add a small delay to ensure the tab expansion happens first
      setTimeout(() => {
        setCompletedAnimations(prev => ({
          ...prev,
          ...newCompletedAnimations
        }));
      }, 100);
    }
  }, [channelScripts]);

  const handleHookChange = (channelId: string, hook: string) => {
    setChannelScripts(prev =>
      prev.map(cs =>
        cs.channelId === channelId ? { ...cs, hook } : cs
      )
    );
  };

  const handleScriptChange = (channelId: string, script: string, colors?: Record<number, string>) => {
    setChannelScripts(prev =>
      prev.map(cs =>
        cs.channelId === channelId ? { ...cs, script, scriptColors: colors } : cs
      )
    );
  };

  const handleRefineScript = async (channelId: string) => {
    const channelScript = channelScripts.find(cs => cs.channelId === channelId);
    if (!channelScript || !channelScript.script.trim()) {
      toast({
        title: "No script to refine",
        description: "Please write or generate a script first.",
        variant: "destructive",
        duration: 3000,
      });
      return;
    }

    setRefiningScript(channelId);
    setGenerationStep('refining');
    setGenerationProgress(50);

    try {
      const response = await fetch('http://localhost:3000/api/refine-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          script: channelScript.script,
          openrouterApiKey: settings.openrouterApiKey,
          openrouterModel: scriptModel,
          userId: user?.id,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to refine script');
      }

      const data = await response.json();

      if (data.success && data.refinedScript) {
        // Update the script with the refined version (clear colors since text has changed)
        setChannelScripts(prev =>
          prev.map(cs =>
            cs.channelId === channelId
              ? { ...cs, script: data.refinedScript, scriptColors: undefined }
              : cs
          )
        );

        toast({
          title: "Script refined",
          description: "Your script has been refined successfully.",
          duration: 3000,
        });
      } else {
        throw new Error('No refined script returned');
      }
    } catch (error: any) {
      console.error('Error refining script:', error);
      toast({
        title: "Refinement failed",
        description: error.message || "Failed to refine the script. Please try again.",
        variant: "destructive",
        duration: 5000,
      });
    } finally {
      setRefiningScript(null);
      setGenerationProgress(0);
      setGenerationStep('initializing');
    }
  };

  const handleRefineHook = async (channelId: string) => {
    const channelScript = channelScripts.find(cs => cs.channelId === channelId);
    if (!channelScript || !channelScript.hook.trim()) {
      toast({
        title: "No hook to refine",
        description: "Please write or generate a hook first.",
        variant: "destructive",
        duration: 3000,
      });
      return;
    }

    setRefiningHook(channelId);
    setGenerationStep('refining');
    setGenerationProgress(50);

    try {
      const response = await fetch('http://localhost:3000/api/refine-hook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          hook: channelScript.hook,
          openrouterApiKey: settings.openrouterApiKey,
          openrouterModel: hookModel,
          userId: user?.id,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to refine hook');
      }

      const data = await response.json();

      if (data.success && data.refinedHook) {
        // Update the hook with the refined version
        setChannelScripts(prev =>
          prev.map(cs =>
            cs.channelId === channelId
              ? { ...cs, hook: data.refinedHook }
              : cs
          )
        );

        toast({
          title: "Hook refined",
          description: "Your hook has been refined successfully.",
          duration: 3000,
        });
      } else {
        throw new Error('No refined hook returned');
      }
    } catch (error: any) {
      console.error('Error refining hook:', error);
      toast({
        title: "Refinement failed",
        description: error.message || "Failed to refine the hook. Please try again.",
        variant: "destructive",
        duration: 5000,
      });
    } finally {
      setRefiningHook(null);
      setGenerationProgress(0);
      setGenerationStep('initializing');
    }
  };

  const handleRewriteScript = async (channelId: string) => {
    const channelScript = channelScripts.find(cs => cs.channelId === channelId);
    if (!channelScript || !channelScript.script.trim()) {
      toast({
        title: "No script to rewrite",
        description: "Please write or generate a script first.",
        variant: "destructive",
        duration: 3000,
      });
      return;
    }

    setRewritingScript(channelId);
    setGenerationStep('refining');
    setGenerationProgress(50);

    try {
      const response = await fetch('http://localhost:3000/api/rewrite-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          script: channelScript.script,
          openrouterApiKey: settings.openrouterApiKey,
          openrouterModel: scriptModel,
          userId: user?.id,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to rewrite script');
      }

      const data = await response.json();

      if (data.success && data.rewrittenScript) {
        // Update the script with the rewritten version (clear colors since text has changed)
        setChannelScripts(prev =>
          prev.map(cs =>
            cs.channelId === channelId
              ? { ...cs, script: data.rewrittenScript, scriptColors: undefined }
              : cs
          )
        );

        toast({
          title: "Script rewritten",
          description: "Your script has been rewritten successfully.",
          duration: 3000,
        });
      } else {
        throw new Error('No rewritten script returned');
      }
    } catch (error: any) {
      console.error('Error rewriting script:', error);
      toast({
        title: "Rewrite failed",
        description: error.message || "Failed to rewrite the script. Please try again.",
        variant: "destructive",
        duration: 5000,
      });
    } finally {
      setRewritingScript(null);
      setGenerationProgress(0);
      setGenerationStep('initializing');
    }
  };

  const handleGenerateAll = () => {
    // Find channels with complete content (both hook and script)
    const completeChannels = channelScripts.filter(cs =>
      cs.hook.trim() !== "" && cs.script.trim() !== ""
    );

    if (completeChannels.length === 0) {
      toast({
        title: "No complete content to generate",
        description: "Please make sure at least one channel has both a hook and script completed.",
        variant: "destructive",
        duration: 5000,
      });
      return;
    }

    // Find channels with partial content
    const partialChannels = channelScripts.filter(cs =>
      (cs.hook.trim() !== "" && cs.script.trim() === "") ||
      (cs.hook.trim() === "" && cs.script.trim() !== "")
    );

    if (partialChannels.length > 0) {
      // Get channel names for incomplete channels
      const partialChannelNames = partialChannels.map(cs => {
        const channel = channels.find(c => c.id === cs.channelId);
        const name = channel?.nickname || channel?.name || "Unknown channel";
        const missingPart = cs.hook.trim() === "" ? "hook" : "script";
        return `${name} (missing ${missingPart})`;
      });

      toast({
        title: "Incomplete content detected",
        description: `The following channels have incomplete content: ${partialChannelNames.join(", ")}`,
        variant: "destructive",
        duration: 5000,
      });
      return;
    }

    // Clean markdown from all texts before generating
    const cleanedChannelScripts = completeChannels.map(cs => ({
      ...cs,
      hook: cleanMarkdown(cs.hook),
      script: cleanMarkdown(cs.script)
    }));

    // All validation passed, generate videos with cleaned text
    onGenerate(cleanedChannelScripts);

    // Clear the scripts from state and localStorage after generation starts
    const clearedScripts = channels.map(channel => ({
      channelId: channel.id,
      hook: "",
      script: "",
      expanded: true
    }));
    setChannelScripts(clearedScripts);
    localStorage.removeItem('multiChannelScriptDrafts');
  };

  // Handle generating just the hook
  const handleGenerateHook = async (channelId: string) => {
    // Validate API keys - prioritize OpenRouter
    if (!settings.openrouterApiKey && !settings.openaiApiKey) {
      toast({
        title: "API Key Required",
        description: "Please add an OpenRouter or OpenAI API key in your settings to generate scripts.",
        variant: "destructive",
        duration: 5000,
      });
      return;
    }

    setGeneratingHook(channelId);
    setGenerationProgress(0);
    setGenerationStep('initializing');

    try {
      // Start progress animation
      setTimeout(() => {
        setGenerationStep('generating_hook');
        setGenerationProgress(25);
      }, 500);

      // Make API call to generate hook only
      const response = await fetch('/api/generate-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          openaiApiKey: settings.openaiApiKey,
          openrouterApiKey: settings.openrouterApiKey,
          openrouterModel: hookModel,
          hookOnly: true, // Signal we only want the hook
          userId: user?.id, // Pass the user ID to use custom prompts
        }),
      });

      // Update progress
      setGenerationProgress(60);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate hook');
      }

      // Get response data
      const data = await response.json();

      // Final progress step
      setGenerationStep('finalizing');
      setGenerationProgress(90);

      if (data.success) {
        // Short delay to show the finalizing step
        setTimeout(() => {
          // Update the channel hook with the generated content and clear the script
          handleHookChange(channelId, data.hook);
          // Clear the script since we have a new hook
          handleScriptChange(channelId, "");

          // Complete the progress
          setGenerationProgress(100);

          // Reset after a short delay
          setTimeout(() => {
            setGeneratingHook(null);
            setGenerationProgress(0);
            setGenerationStep('initializing');
          }, 500);
        }, 500);
      } else {
        throw new Error(data.error || 'Failed to generate hook');
      }
    } catch (error) {
      toast({
        title: "Error generating hook",
        description: error instanceof Error ? error.message : "Something went wrong while generating the hook",
        variant: "destructive",
        duration: 5000,
      });
      setGeneratingHook(null);
      setGenerationProgress(0);
      setGenerationStep('initializing');
    }
  };

  // Generate just the script (for a channel that already has a hook)
  const handleGenerateScript = async (channelId: string) => {
    // Get the current hook for this channel
    const currentHook = channelScripts.find(cs => cs.channelId === channelId)?.hook;

    // Validate the hook
    if (!currentHook || currentHook.trim() === "") {
      toast({
        title: "Hook Required",
        description: "Please enter a hook first before generating a script.",
        variant: "destructive",
        duration: 5000,
      });
      return;
    }

    // Validate API keys - prioritize OpenRouter
    if (!settings.openrouterApiKey && !settings.openaiApiKey) {
      toast({
        title: "API Key Required",
        description: "Please add an OpenRouter or OpenAI API key in your settings to generate scripts.",
        variant: "destructive",
        duration: 5000,
      });
      return;
    }

    setGeneratingSingleChannel(channelId);
    setGenerationProgress(0);
    setGenerationStep('initializing');

    // --- Use EventSource for SSE ---
    const eventSourceUrl = '/api/generate-script';

    // Create the POST body
    const body = JSON.stringify({
      openaiApiKey: settings.openaiApiKey,
      openrouterApiKey: settings.openrouterApiKey,
      openrouterModel: scriptModel,
      customHook: currentHook,
      userId: user?.id,
    });

    // Since EventSource doesn't directly support POST, we'll use fetch to initiate
    // the request but handle the response as a stream.
    // This is a common workaround.
    try {
      const response = await fetch(eventSourceUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream' // Important: Indicate we expect a stream
        },
        body: body,
      });

      if (!response.ok || !response.body) {
        const errorData = response.headers.get('content-type')?.includes('application/json')
          ? await response.json()
          : { error: `Request failed with status ${response.status}` };
        throw new Error(errorData.error || 'Failed to establish stream connection');
      }

      // Process the stream
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processStream = async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            console.log('Stream finished.');
            // Check if generation was successful before resetting
            const finalState = generationStep;
            if (finalState !== 'finalizing') { // Ensure completion message was received
              console.warn('Stream ended unexpectedly before completion event.');
              // Optionally handle this as an error or incomplete state
            }
            break; // Exit the loop
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || ''; // Keep the last partial message

          for (const lineBlock of lines) {
            if (!lineBlock.trim()) continue;

            let event = 'message'; // Default event type
            let dataStr = '';
            const eventMatch = lineBlock.match(/^event: (.*)$/m);
            if (eventMatch) {
              event = eventMatch[1].trim();
            }
            const dataMatch = lineBlock.match(/^data: (.*)$/m);
            if (dataMatch) {
              dataStr = dataMatch[1].trim();
            }

            if (!dataStr) continue; // Skip if no data

            try {
              const parsedData = JSON.parse(dataStr);
              console.log('Received SSE:', { event, parsedData });

              if (event === 'status') {
                setGenerationStep(parsedData.step);
                setGenerationProgress(parsedData.progress);
              } else if (event === 'data') {
                // Final success data
                setGenerationStep('finalizing');
                setGenerationProgress(100);

                // Short delay to show 100%
                setTimeout(() => {
                  handleScriptChange(channelId, parsedData.script); // Update script state
                  // Reset state after completion
                  setTimeout(() => {
                    setGeneratingSingleChannel(null);
                    setGenerationProgress(0);
                    setGenerationStep('initializing');
                  }, 500); // Delay before resetting
                }, 300); // Delay to show 100%

                reader.cancel(); // Close the stream reader as we are done
                return; // Exit processing loop

              } else if (event === 'error') {
                // Handle error from backend
                console.error('SSE Error Event:', parsedData.message);
                toast({
                  title: "Error generating script",
                  description: parsedData.message || "An error occurred during generation.",
                  variant: "destructive",
                  duration: 5000,
                });
                reader.cancel(); // Close the stream on error
                setGeneratingSingleChannel(null);
                setGenerationProgress(0);
                setGenerationStep('initializing');
                return; // Exit processing loop
              }
            } catch (parseError) {
              console.error('Error parsing SSE data:', parseError, 'Raw data:', dataStr);
            }
          }
        }
      };

      await processStream();

    } catch (error) {
      console.error('Error during SSE fetch/processing:', error);
      toast({
        title: "Error generating script",
        description: error instanceof Error ? error.message : "Something went wrong while processing the script generation.",
        variant: "destructive",
        duration: 5000,
      });
      setGeneratingSingleChannel(null);
      setGenerationProgress(0);
      setGenerationStep('initializing');
    }
  };

  const isValid = channelScripts.some(cs =>
    cs.hook.trim() !== "" && cs.script.trim() !== ""
  );

  // Check if any kind of generation is happening
  const isAnyGenerationActive = generatingSingleChannel !== null || generatingHook !== null;

  // Count how many channels have content and are selected
  const channelsWithContent = channelScripts.filter(cs =>
    cs.hook.trim() !== "" && cs.script.trim() !== ""
  ).length;

  // Total count is now just the total number of channels
  const totalChannelsCount = channels.length;

  // Check generation type for a specific channel
  const getGenerationTypeForChannel = (channelId: string) => {
    if (generatingHook === channelId) return 'hook';
    if (generatingSingleChannel === channelId) return 'script';
    return null;
  };

  // Navigation functions
  const goToNextChannel = () => {
    const currentIndex = channels.findIndex(c => c.id === activeTab);
    if (currentIndex < channels.length - 1) {
      setActiveTab(channels[currentIndex + 1].id);
    }
  };

  const goToPreviousChannel = () => {
    const currentIndex = channels.findIndex(c => c.id === activeTab);
    if (currentIndex > 0) {
      setActiveTab(channels[currentIndex - 1].id);
    }
  };

  // Add keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goToNextChannel();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goToPreviousChannel();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeTab, channels]);

  // Create a custom DialogContent component without the close button
  const CustomDialogContent = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
  >(({ className, children, ...props }, ref) => (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
          className
        )}
        {...props}
      >
        {children}
        {/* No close button here */}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  ));
  CustomDialogContent.displayName = "CustomDialogContent";

  // If not open, don't render anything to prevent flickering
  if (!isOpen) {
    return null;
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open: boolean) => {
        if (!open) {
          // Start closing animation
          setIsClosing(true);

          // Wait for animation to complete before actually closing
          setTimeout(() => {
            onOpenChange(false);
            setIsClosing(false);
          }, 200); // Match this with the animation duration
        } else {
          onOpenChange(true);
        }
      }}
    >
      <DialogContent
        className={cn(
          "bg-[#222222] text-white border border-white/10 p-6",
          "sm:max-w-[1000px] max-h-[90vh] h-[90vh] overflow-hidden flex flex-col",
          "hide-close-button",
          isClosing && "dialog-closing"
        )}
      >
        <style jsx global>{`
          /* Target the close button in Radix UI Dialog with high specificity */
          [data-radix-popper-content-wrapper] [role="dialog"] button[type="button"][data-state] {
            display: none !important;
          }
          
          /* Target by exact class names used in shadcn/ui Dialog */
          .fixed.z-50.gap-4.bg-background.p-6.shadow-lg button[type="button"][class*="absolute"] {
            display: none !important;
          }
          
          /* Target by position - most Dialog close buttons are positioned absolutely in the top-right */
          .hide-close-button button[type="button"][class*="absolute"][class*="right"] {
            display: none !important;
          }
          
          /* Custom scrollbar styles */
          textarea::-webkit-scrollbar {
            width: 6px;
          }
          
          textarea::-webkit-scrollbar-track {
            background: transparent;
          }
          
          textarea::-webkit-scrollbar-thumb {
            background-color: #444444;
            border-radius: 3px;
          }
          
          textarea::-webkit-scrollbar-corner {
            background: transparent;
          }
          
          /* Firefox scrollbar */
          textarea {
            scrollbar-width: thin;
            scrollbar-color: #444444 transparent;
          }
          
          /* Animation styles */
          @keyframes scaleIn {
            0% {
              transform: translate(10px, 0) scale(0);
              opacity: 0;
            }
            40% {
              transform: translate(0, 0) scale(1.3);
            }
            70% {
              transform: scale(0.9);
            }
            100% {
              transform: scale(1);
              opacity: 1;
            }
          }
          
          @keyframes pulse {
            0%, 100% {
              opacity: 1;
            }
            50% {
              opacity: 0.6;
            }
          }
          
          .animate-pulse {
            animation: pulse 1.5s ease-in-out infinite;
          }
          
          @keyframes tabExpand {
            0% {
              padding-right: 1rem;
            }
            100% {
              padding-right: 2rem;
            }
          }
          
          .animate-tab-expand {
            animation: tabExpand 0.3s ease-out forwards;
          }
          
          /* Dialog closing animation */
          @keyframes dialogClose {
            0% {
              opacity: 1;
              transform: scale(1);
            }
            100% {
              opacity: 0;
              transform: scale(0.95);
            }
          }
          
          .dialog-closing {
            animation: dialogClose 0.2s ease-in forwards;
          }
        `}</style>

        <DialogHeader className="mb-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleBackToChannels}
                className="rounded-full hover:bg-white/10"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <DialogTitle className="text-2xl font-bold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-yellow-500" />
                  Write Scripts
                </DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  Create hooks and scripts for {totalChannelsCount} channels
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex flex-col items-end mr-2">
                <span className="text-xs text-muted-foreground mb-1">AI Model</span>
                <Select value={hookModel} onValueChange={(val) => {
                  setHookModel(val);
                  setScriptModel(val);
                }}>
                  <SelectTrigger className="w-[180px] h-8 text-xs bg-[#333] border-[#444]">
                    <SelectValue placeholder="Select Model" />
                  </SelectTrigger>
                  <SelectContent>
                    {OPENROUTER_MODELS.map(model => (
                      <SelectItem key={model.id} value={model.id} className="text-xs">
                        {model.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                onClick={handleGenerateAll}
                disabled={channelsWithContent === 0 || isAnyGenerationActive}
                className={cn(
                  "gap-2 transition-all duration-300",
                  channelsWithContent > 0
                    ? "bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600 text-white shadow-lg shadow-orange-500/20"
                    : "bg-[#333] text-gray-400"
                )}
              >
                {isAnyGenerationActive ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Generate {channelsWithContent > 0 ? `${channelsWithContent} Videos` : "Videos"}
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 flex gap-6">
          {/* Sidebar - Channel List */}
          <div className="w-64 flex-shrink-0 flex flex-col bg-[#1A1A1A] rounded-lg border border-white/5 overflow-hidden">
            <div className="p-3 border-b border-white/5 bg-white/5">
              <h3 className="text-sm font-medium text-muted-foreground">Channels</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {channels.map((channel, index) => {
                const hasContent = completedAnimations[channel.id] ||
                  (channelScripts.find(cs => cs.channelId === channel.id)?.hook.trim() !== "" &&
                    channelScripts.find(cs => cs.channelId === channel.id)?.script.trim() !== "");

                const isActive = activeTab === channel.id;

                return (
                  <button
                    key={channel.id}
                    onClick={() => setActiveTab(channel.id)}
                    className={cn(
                      "w-full flex items-center gap-3 p-2 rounded-md text-left transition-all duration-200 group relative overflow-hidden",
                      isActive ? "bg-primary/20 text-white" : "hover:bg-white/5 text-muted-foreground hover:text-white"
                    )}
                  >
                    {isActive && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r-full" />
                    )}

                    <div className="relative">
                      <div className={cn(
                        "w-8 h-8 rounded-full overflow-hidden border flex items-center justify-center transition-all duration-300",
                        isActive ? "border-primary" : "border-white/10 group-hover:border-white/30"
                      )}>
                        {channel.image_url ? (
                          <img src={channel.image_url} alt={channel.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-bold">
                            {(channel.nickname || channel.name).charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>

                      {hasContent && (
                        <div className={cn(
                          "absolute -bottom-1 -right-1 bg-green-500 text-black rounded-full p-0.5 shadow-sm transform transition-transform duration-300",
                          completedAnimations[channel.id] ? "scale-100" : "scale-0"
                        )}>
                          <Check className="w-2 h-2 stroke-[4]" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-center">
                        <span className={cn("text-sm font-medium truncate", isActive && "text-primary")}>
                          {channel.nickname || channel.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] opacity-70">
                        <span className="truncate">{channel.platform}</span>
                        {hasContent && <span className="text-green-500 ml-auto font-bold">Ready</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-3 border-t border-white/5 bg-white/5 text-[10px] text-center text-muted-foreground">
              {channelsWithContent} of {totalChannelsCount} ready
            </div>
          </div>

          {/* Main Content - Editor */}
          <div className="flex-1 flex flex-col min-w-0 bg-[#2A2A2A] rounded-lg border border-white/5 overflow-hidden">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col h-full">
              <div className="flex-1 overflow-hidden relative">
                {channels.map(channel => {
                  const channelScript = channelScripts.find(cs => cs.channelId === channel.id);
                  if (!channelScript) return null;

                  const generationType = getGenerationTypeForChannel(channel.id);

                  return (
                    <TabsContent
                      key={channel.id}
                      value={channel.id}
                      className="h-full m-0 p-4 data-[state=active]:flex flex-col absolute inset-0"
                    >
                      <ChannelScriptEditor
                        channel={channel}
                        channelScript={channelScript}
                        isGeneratingHook={generatingHook === channel.id}
                        isGeneratingScript={generatingSingleChannel === channel.id}
                        isRefining={refiningScript === channel.id}
                        isRefiningHook={refiningHook === channel.id}
                        isRewritingScript={rewritingScript === channel.id}
                        isAnyGenerationActive={isAnyGenerationActive}
                        onHookChange={(val) => handleHookChange(channel.id, val)}
                        onScriptChange={(val, colors) => handleScriptChange(channel.id, val, colors)}
                        onGenerateHook={() => handleGenerateHook(channel.id)}
                        onRefineHook={() => handleRefineHook(channel.id)}
                        onRewriteScript={() => handleRewriteScript(channel.id)}
                        onGenerateScript={() => handleGenerateScript(channel.id)}
                        onRefineScript={() => handleRefineScript(channel.id)}
                        generationStep={generationStep}
                        generationProgress={generationProgress}
                        generationType={generationType}
                      />
                    </TabsContent>
                  );
                })}
              </div>
            </Tabs>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
