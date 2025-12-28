import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Settings as SettingsIcon, Upload, Plus, Pencil, Trash2, Key, Bot, Mic2, BrainCircuit, Users2, Check, Type, Music, User, Palette, FileText } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { ChannelProfile } from "@/types/channel";
import { useAuth } from "@/contexts/AuthContext";
import { useUserSettings } from "@/contexts/UserSettingsContext";
import { useChannelProfiles } from "@/contexts/ChannelProfileContext";
import {
  APISettings,
  ChannelProfiles,
  CreateProfileDialog,
  DeleteProfileDialog,
  EditProfileDialog,
  FontSettings,
  PromptSettings,
  AudioSettings,
  VideoSettings,
  type Font,
  type VoiceModel,
  type Voice,
  type APIKeyErrors,
  type EditingKeys,
  type StyleOption,
  defaultFonts,
  styles
} from "./settings/index";

// Default system prompts
const DEFAULT_HOOK_PROMPT = `System Instructions for Emotion-Evoking Reddit Hook Generation
Purpose

Generate a single-sentence Reddit-style question designed to immediately spark emotional interest and compel a story response.

Length and Format

Exactly one sentence.

Ends with a question mark.

8–14 words for maximum punch and readability.

Only output the question itself with no additional text.

Tone and Voice

Written in a casual, conversational Reddit tone that feels like a real user posting in a personal storytelling subreddit.

Carries the same directness, informality, and immediacy found in high-engagement Reddit prompts.

Sounds like someone asking a question they genuinely want answered, not a formal prompt.

Reflects spoken language patterns rather than polished writing.

Emotional Impact

Every question should:

Create instant curiosity as the primary emotional force.

Carry an additional emotional flavor such as:

shock

disbelief

frustration

tension

dread

amazement

anger

embarrassment

sadness

humor

The emotional tone should arise naturally from the wording and context implied by the question.

Content Behavior

The question implies a specific type of intense human situation without ever describing an event.

Hints at conflict, confrontation, wrongdoing, surprise, or personal stakes.

Invites the responder to tell a specific personal incident.

Broad enough to allow many different story directions.

Contains no proper nouns, no narrative details, and no examples.

Focuses purely on prompting a strong story without explaining how.

Output Rules

Output only the question.

No labels.

No commentary.

No formatting beyond plain text.`;

const DEFAULT_SCRIPT_PROMPT = `You are writing a first-person Reddit story.

## WHAT MAKES A GOOD STORY
Good Reddit stories have LAYERS. They plant seeds early that pay off later. They have multiple characters doing things that seem unrelated until the end connects them. The reader should think "THAT'S why that happened" when the truth comes out.

BAD STORY (linear): I noticed X. I investigated. I confronted them. They admitted it. The end.
GOOD STORY (layered): I noticed X. Meanwhile, Y was acting strange for reasons I didn't understand. Z kept doing something odd I brushed off. Then everything clicked—X, Y, and Z were all connected.

## REQUIRED STRUCTURE
1. OPENING: Start with a mundane moment. Introduce a character or detail that seems unimportant but will matter later.
2. BUILDUP: Show the main problem developing. Also show OTHER strange things happening that don't seem related yet.
3. ESCALATION: Things get worse. Multiple threads are developing. The protagonist is confused.
4. REVELATION: One moment where everything connects. The mystery character/detail from the opening suddenly makes sense.
5. AFTERMATH: Show how people changed. One or two sentences. Stop.

## HARD REQUIREMENTS
- The story must answer the hook question directly
- Someone must actually do something wrong (not just be suspected)
- An unexplained detail from the first 20% must be explained by the ending
- At least one character's behavior must visibly change by the end
- Everything must be realistic—no crime rings, no elaborate schemes, just normal human conflict

## GOOD SETTINGS (use these)
- Family gatherings: Thanksgiving, weddings, funerals, reunions
- School: classrooms, sports teams, parent-teacher dynamics
- Dating and relationships: discovering who someone really is
- Friendships: betrayal, loyalty tested, people showing true colors
- Extended family: in-laws, step-parents, inheritance, old grudges

## GOOD CONFLICTS (use these)
- Someone trusted turns out to be two-faced
- A quiet person finally stands up for themselves or someone else
- Someone's cruelty is exposed publicly
- Power dynamics shift (the bully becomes the bullied, the victim gets vindicated)
- Secrets come out that reframe everything
- Someone gets exactly what they deserve

## BANNED
- Feel-good endings where everyone was secretly good
- Workplace or office settings
- Neighborhood disputes or HOA drama
- Crime: theft, scams, trafficking, hacking, police involvement
- Stories where the narrator just observes and reports to authorities
- Linear "I saw it, I confronted it, done" structures
- Fantastical reveals (secret agents, hidden professions, unlikely coincidences)

## FORMAT
- First-person, past tense, male protagonist
- 400-600 words
- Raw, honest tone—like venting to strangers
- No title, no markdown, just the story
`;

export const Settings = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const { settings, loading: settingsLoading, saveSettings } = useUserSettings();
  const {
    profiles,
    loading: profilesLoading,
    createProfile,
    updateProfile,
    deleteProfile
  } = useChannelProfiles();

  const [customFonts, setCustomFonts] = useState<Font[]>([]);
  const [loadingFonts, setLoadingFonts] = useState(false);
  const [channelImage, setChannelImage] = useState<string | null>(null);
  const [imageLoadErrors, setImageLoadErrors] = useState<Record<string, boolean>>({});
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [profileToDeleteId, setProfileToDeleteId] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState<ChannelProfile | null>(null);
  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileFont, setNewProfileFont] = useState(defaultFonts[0].name);
  const [newProfileVoiceId, setNewProfileVoiceId] = useState("");
  const [newProfileStyle, setNewProfileStyle] = useState<StyleOption>('single');
  const [newProfileBackgroundMusic, setNewProfileBackgroundMusic] = useState(false);

  const [openrouterModel, setOpenrouterModel] = useState(settings.openrouterModel || "");
  const [openrouterApiKey, setOpenrouterApiKey] = useState(settings.openrouterApiKey || "");
  const [localElevenlabsApiKey, setLocalElevenlabsApiKey] = useState(settings.elevenlabsApiKey || "");
  const [localElevenlabsVoiceModel, setLocalElevenlabsVoiceModel] = useState(settings.elevenlabsVoiceModel || "");
  const [localOpenaiApiKey, setLocalOpenaiApiKey] = useState(settings.openaiApiKey || "");
  const [hookSystemPrompt, setHookSystemPrompt] = useState(settings.hookSystemPrompt || DEFAULT_HOOK_PROMPT);
  const [scriptSystemPrompt, setScriptSystemPrompt] = useState(settings.scriptSystemPrompt || DEFAULT_SCRIPT_PROMPT);
  const [audioSpeedPitch, setAudioSpeedPitch] = useState(settings.audioSpeedPitch || 1.0);
  const [defaultFont, setDefaultFont] = useState(settings.defaultFont || defaultFonts[0].name);
  const [customVideoPath, setCustomVideoPath] = useState(settings.customVideoPath || "C:\\Users\\maddo\\OneDrive\\Desktop\\reddit-clipper-v2-1\\backend\\public\\background-videos");
  const [voiceModels, setVoiceModels] = useState<VoiceModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [apiKeyErrors, setApiKeyErrors] = useState<APIKeyErrors>({
    openai: "",
    openrouter: "",
    elevenlabs: ""
  });
  const [editingKeys, setEditingKeys] = useState<EditingKeys>({
    openai: false,
    openrouter: false,
    elevenlabs: false
  });
  const [activeTab, setActiveTab] = useState("basic");

  const allFonts = [...defaultFonts, ...customFonts];

  // Function to load a font using @font-face
  const loadCustomFont = (font: Font) => {
    if (!font.url) return;

    // Check if it's a Google Fonts URL
    if (font.url.includes('fonts.googleapis.com')) {
      // For Google Fonts, we need to add a link element
      const linkId = `font-${font.name}`;

      // Check if the link already exists
      if (document.getElementById(linkId)) return;

      const link = document.createElement('link');
      link.href = font.url;
      link.rel = 'stylesheet';
      link.id = linkId;

      document.head.appendChild(link);
      return;
    }

    // For direct font files
    try {
      // Create a style element for the @font-face declaration
      const styleId = `font-face-${font.name}`;

      // Check if the style already exists
      if (document.getElementById(styleId)) return;

      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        @font-face {
          font-family: '${font.family}';
          src: url('${font.url}') format('truetype');
          font-weight: normal;
          font-style: normal;
        }
      `;

      document.head.appendChild(style);

      // Also load the font using FontFace API for better browser support
      const fontFace = new FontFace(font.family, `url(${font.url})`);
      fontFace.load().then((loadedFont) => {
        // @ts-ignore - TypeScript doesn't recognize the add method but it exists
        document.fonts.add(loadedFont);
      }).catch((error) => {
        console.error(`Error creating FontFace for ${font.name}:`, error);
      });
    } catch (error) {
      console.error(`Error loading font ${font.name}:`, error);
    }
  };

  // Effect to update local state when settings are loaded
  useEffect(() => {
    if (!settingsLoading && settings) {
      setOpenrouterModel(settings.openrouterModel || "");
      setOpenrouterApiKey(settings.openrouterApiKey || "");
      setLocalElevenlabsApiKey(settings.elevenlabsApiKey || "");
      setLocalElevenlabsVoiceModel(settings.elevenlabsVoiceModel || "");
      setLocalOpenaiApiKey(settings.openaiApiKey || "");
      setHookSystemPrompt(settings.hookSystemPrompt || DEFAULT_HOOK_PROMPT);
      let loadedScriptPrompt = settings.scriptSystemPrompt || DEFAULT_SCRIPT_PROMPT;
      // Force reset if the old "Comedic Justice" prompt is detected in the cache
      if (loadedScriptPrompt.includes("Comedic Justice")) {
        console.log("Detected outdated 'Comedic Justice' prompt, resetting to new default.");
        loadedScriptPrompt = DEFAULT_SCRIPT_PROMPT;
      }
      setScriptSystemPrompt(loadedScriptPrompt);
      setAudioSpeedPitch(settings.audioSpeedPitch || 1.0);
      setDefaultFont(settings.defaultFont || defaultFonts[0].name);
      setCustomVideoPath(settings.customVideoPath || "");
      setApiKeyErrors({
        openai: "",
        openrouter: "",
        elevenlabs: ""
      });
    }
  }, [settings, settingsLoading]);

  // Function to fetch voice models from ElevenLabs
  const fetchVoiceModels = async () => {
    if (!localElevenlabsApiKey) {
      toast({
        title: "API Key Required",
        description: "Please enter your ElevenLabs API key first.",
        variant: "destructive",
        duration: 2000,
      });
      return;
    }

    setLoadingModels(true);
    try {
      const response = await fetch('https://api.elevenlabs.io/v1/models', {
        headers: {
          'Accept': 'application/json',
          'xi-api-key': localElevenlabsApiKey
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch voice models');
      }

      const data = await response.json();
      const ttsModels = data.filter((model: VoiceModel) => model.can_do_text_to_speech);
      setVoiceModels(ttsModels);

      if (!localElevenlabsVoiceModel && ttsModels.length > 0) {
        setLocalElevenlabsVoiceModel(ttsModels[0].model_id);
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch voice models. Please check your API key.",
        variant: "destructive",
        duration: 2000,
      });
    } finally {
      setLoadingModels(false);
    }
  };

  // Effect to fetch models when API key changes
  useEffect(() => {
    if (localElevenlabsApiKey) {
      fetchVoiceModels();
    }
  }, [localElevenlabsApiKey]);

  // Function to fetch voices from ElevenLabs
  const fetchVoices = async () => {
    if (!localElevenlabsApiKey) {
      toast({
        title: "API Key Required",
        description: "Please enter your ElevenLabs API key first.",
        variant: "destructive",
        duration: 2000,
      });
      return;
    }

    setLoadingVoices(true);
    try {
      const response = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: {
          'Accept': 'application/json',
          'xi-api-key': localElevenlabsApiKey
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch voices');
      }

      const data = await response.json();
      setVoices(data.voices);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to fetch voices. Please check your API key.",
        variant: "destructive",
        duration: 2000,
      });
    } finally {
      setLoadingVoices(false);
    }
  };

  // Effect to fetch voices when API key changes
  useEffect(() => {
    if (localElevenlabsApiKey) {
      fetchVoices();
    }
  }, [localElevenlabsApiKey]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    try {
      const fileName = `${crypto.randomUUID()}.${file.name.split('.').pop()}`;
      const filePath = `${user.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('profile-images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = await supabase.storage
        .from('profile-images')
        .createSignedUrl(filePath, 365 * 24 * 60 * 60);

      if (!data?.signedUrl) {
        throw new Error('Failed to generate signed URL');
      }

      setChannelImage(data.signedUrl);
    } catch (error: any) {
      toast({
        title: "Error uploading image",
        description: error.message,
        variant: "destructive",
        duration: 2000,
      });
    }
  };

  const handleEditProfile = async (profile: ChannelProfile) => {
    setEditingProfile(profile);
    setChannelImage(profile.image_url);
    setIsEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingProfile) return;

    try {
      console.log('Saving profile with background_video_type:', editingProfile.background_video_type);
      const selectedFont = allFonts.find(f => f.name === editingProfile.font);
      await updateProfile(editingProfile.id, {
        name: editingProfile.name,
        nickname: editingProfile.nickname,
        image_url: channelImage,
        font: editingProfile.font,
        font_url: selectedFont?.url || undefined,
        voice_id: editingProfile.voice_id,
        style: editingProfile.style,
        has_background_music: editingProfile.has_background_music,
        background_music_volume: editingProfile.background_music_volume,
        background_video_type: editingProfile.background_video_type,
        hook_animation_type: editingProfile.hook_animation_type || 'fall',
        subtitle_size: editingProfile.subtitle_size !== undefined && editingProfile.subtitle_size !== null
          ? editingProfile.subtitle_size
          : 64,
        stroke_size: editingProfile.stroke_size !== undefined && editingProfile.stroke_size !== null
          ? editingProfile.stroke_size
          : 8
      });

      setIsEditDialogOpen(false);
      setEditingProfile(null);
      setChannelImage(null);

      toast({
        title: "Profile updated",
        description: "The channel profile has been updated successfully.",
        duration: 2000,
      });
    } catch (error: any) {
      toast({
        title: "Error updating profile",
        description: error.message,
        variant: "destructive",
        duration: 2000,
      });
    }
  };

  const handleDeleteProfile = async (id: string) => {
    try {
      await deleteProfile(id);
      setIsDeleteDialogOpen(false);
      setProfileToDeleteId(null);

      toast({
        title: "Profile deleted",
        description: "The channel profile has been deleted.",
        duration: 2000,
      });
    } catch (error: any) {
      toast({
        title: "Error deleting profile",
        description: error.message,
        variant: "destructive",
        duration: 2000,
      });
    }
  };

  const handleCreateProfile = async (data: {
    name: string;
    image_url: string | null;
    font: string;
    voice_id?: string;
    style: 'single' | 'grouped';
    has_background_music: boolean;
    background_music_volume?: number;
    background_video_type: 'gameplay' | 'satisfying';
    hook_animation_type: 'fall' | 'float';
    subtitle_size: number;
    stroke_size: number;
  }) => {
    try {
      const selectedFont = allFonts.find(f => f.name === data.font);
      await createProfile({
        ...data,
        background_music_volume: data.background_music_volume || 0.015,
        font_url: selectedFont?.url || undefined,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });

      setIsDialogOpen(false);
      setChannelImage(null);

      toast({
        title: "Profile created",
        description: "Your channel profile has been created successfully.",
        duration: 2000,
      });
    } catch (error: any) {
      toast({
        title: "Error creating profile",
        description: error.message,
        variant: "destructive",
        duration: 2000,
      });
    }
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      await saveSettings({
        openrouterApiKey,
        openrouterModel,
        elevenlabsApiKey: localElevenlabsApiKey,
        elevenlabsVoiceModel: localElevenlabsVoiceModel,
        openaiApiKey: localOpenaiApiKey,
        hookSystemPrompt,
        scriptSystemPrompt,
        audioSpeedPitch,
        defaultFont,
        customVideoPath
      });

      setApiKeyErrors({
        openai: "",
        openrouter: "",
        elevenlabs: ""
      });

      setEditingKeys({
        openai: false,
        openrouter: false,
        elevenlabs: false
      });

      toast({
        title: "Settings saved",
        description: "Your settings have been saved successfully.",
        duration: 2000,
      });
    } catch (error: any) {
      toast({
        title: "Error saving settings",
        description: error.message,
        variant: "destructive",
        duration: 2000,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const validateOpenAIKey = (key: string) => {
    if (!key) return "";
    const regex = /^sk-proj-[a-zA-Z0-9_]{156}$/;
    return regex.test(key) ? "" : "Invalid OpenAI API key format. Should start with 'sk-proj-' followed by 156 characters.";
  };

  const validateOpenRouterKey = (key: string) => {
    if (!key) return "";
    const regex = /^sk-or-v1-[a-f0-9]{64}$/;
    return regex.test(key) ? "" : "Invalid OpenRouter API key format. Should start with 'sk-or-v1-' followed by 64 characters.";
  };

  const validateElevenLabsKey = (key: string) => {
    if (!key) return "";
    const regex = /^sk_[a-f0-9]{48}$/;
    return regex.test(key) ? "" : "Invalid ElevenLabs API key format. Should start with 'sk_' followed by 48 characters.";
  };

  const handleOpenAIKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLocalOpenaiApiKey(value);
    setEditingKeys(prev => ({ ...prev, openai: true }));
    if (value) {
      setApiKeyErrors(prev => ({ ...prev, openai: validateOpenAIKey(value) }));
    } else {
      setApiKeyErrors(prev => ({ ...prev, openai: "" }));
    }
  };

  const handleOpenRouterKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setOpenrouterApiKey(value);
    setEditingKeys(prev => ({ ...prev, openrouter: true }));
    if (value) {
      setApiKeyErrors(prev => ({ ...prev, openrouter: validateOpenRouterKey(value) }));
    } else {
      setApiKeyErrors(prev => ({ ...prev, openrouter: "" }));
    }
  };

  const handleElevenLabsKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLocalElevenlabsApiKey(value);
    setEditingKeys(prev => ({ ...prev, elevenlabs: true }));
    if (value) {
      setApiKeyErrors(prev => ({ ...prev, elevenlabs: validateElevenLabsKey(value) }));
    } else {
      setApiKeyErrors(prev => ({ ...prev, elevenlabs: "" }));
    }
  };

  // Function to validate font file
  const validateFontFile = (file: File) => {
    const validExtensions = ['.ttf', '.otf', '.woff', '.woff2'];
    const extension = '.' + file.name.split('.').pop()?.toLowerCase();
    return validExtensions.includes(extension);
  };

  // Function to handle font upload
  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    if (!validateFontFile(file)) {
      toast({
        title: "Invalid font file",
        description: "Please upload a valid font file (.ttf, .otf, .woff, or .woff2)",
        variant: "destructive",
        duration: 2000,
      });
      return;
    }

    setLoadingFonts(true);
    try {
      const fileName = `${crypto.randomUUID()}-${file.name}`;
      const filePath = `${user.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('fonts')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = await supabase.storage
        .from('fonts')
        .createSignedUrl(filePath, 365 * 24 * 60 * 60);

      if (!data?.signedUrl) {
        throw new Error('Failed to generate signed URL');
      }

      const newFont: Font = {
        name: file.name.split('.')[0],
        url: data.signedUrl,
        isDefault: false,
        family: file.name.split('.')[0]
      };




      setCustomFonts(prev => [...prev, newFont]);
      loadCustomFont(newFont);

      toast({
        title: "Font uploaded",
        description: "Your custom font has been uploaded successfully.",
        duration: 2000,
      });
    } catch (error: any) {
      toast({
        title: "Error uploading font",
        description: error.message,
        variant: "destructive",
        duration: 2000,
      });
    } finally {
      setLoadingFonts(false);
    }
  };

  // Function to delete a font
  const handleDeleteFont = async (fontName: string) => {
    if (!user) return;

    try {
      const { data: files, error: listError } = await supabase.storage
        .from('fonts')
        .list(`${user.id}/`);

      if (listError) throw listError;

      const fontFile = files.find(file => file.name.includes(fontName));
      if (!fontFile) {
        throw new Error('Font file not found');
      }

      const { error: deleteError } = await supabase.storage
        .from('fonts')
        .remove([`${user.id}/${fontFile.name}`]);

      if (deleteError) throw deleteError;

      setCustomFonts(prev => prev.filter(font => font.name !== fontName));

      toast({
        title: "Font deleted",
        description: "The font has been removed successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Error deleting font",
        description: error.message,
        variant: "destructive",
        duration: 2000,
      });
    }
  };

  // Add this function to load default fonts
  const loadDefaultFonts = async () => {
    const loadPromises = defaultFonts
      .filter(font => font.url)
      .map(font => loadCustomFont(font));

    await Promise.all(loadPromises);
  };

  // Add this effect to load default fonts on mount
  useEffect(() => {
    loadDefaultFonts();
  }, []);



  // Add preload images effect
  useEffect(() => {
    if (!profiles) return;

    // Reset image load errors when profiles change
    setImageLoadErrors({});

    // Preload all profile images
    profiles.forEach(profile => {
      if (profile.image_url) {
        const img = new Image();
        img.src = profile.image_url;
        img.onload = () => {
          setImageLoadErrors(prev => ({
            ...prev,
            [profile.id]: false
          }));
        };
        img.onerror = () => {
          setImageLoadErrors(prev => ({
            ...prev,
            [profile.id]: true
          }));
        };
      }
    });
  }, [profiles]);

  const handlePromptChange = (newHookPrompt: string, newScriptPrompt: string) => {
    setHookSystemPrompt(newHookPrompt);
    setScriptSystemPrompt(newScriptPrompt);
    handleSaveSettings();
  };

  const handleResetPrompts = () => {
    setHookSystemPrompt(DEFAULT_HOOK_PROMPT);
    setScriptSystemPrompt(DEFAULT_SCRIPT_PROMPT);
    handleSaveSettings();
  };

  return (
    <Card className="w-full p-6 backdrop-blur-lg bg-[#F1F1F1]/10">
      <div className="space-y-8">
        <ChannelProfiles
          profiles={profiles}
          profilesLoading={profilesLoading}
          imageLoadErrors={imageLoadErrors}
          onEditProfile={handleEditProfile}
          onDeleteProfile={(id) => {
            setProfileToDeleteId(id);
            setIsDeleteDialogOpen(true);
          }}
          onCreateProfile={() => {
            setChannelImage(null);
            setIsDialogOpen(true);
          }}
        />

        <APISettings
          openrouterModel={openrouterModel}
          openrouterApiKey={openrouterApiKey}
          elevenlabsApiKey={localElevenlabsApiKey}
          elevenlabsVoiceModel={localElevenlabsVoiceModel}
          openaiApiKey={localOpenaiApiKey}
          voiceModels={voiceModels}
          loadingModels={loadingModels}
          apiKeyErrors={apiKeyErrors}
          editingKeys={editingKeys}
          isSaving={isSaving}
          onOpenAIKeyChange={handleOpenAIKeyChange}
          onOpenRouterKeyChange={handleOpenRouterKeyChange}
          onElevenLabsKeyChange={handleElevenLabsKeyChange}
          onOpenRouterModelChange={setOpenrouterModel}
          onElevenLabsVoiceModelChange={setLocalElevenlabsVoiceModel}
          onSaveSettings={handleSaveSettings}
        />

        <PromptSettings
          hookSystemPrompt={hookSystemPrompt}
          scriptSystemPrompt={scriptSystemPrompt}
          isSaving={isSaving}
          onPromptChange={handlePromptChange}
          onResetPrompts={handleResetPrompts}
        />

        <AudioSettings
          audioSpeedPitch={audioSpeedPitch}
          onAudioSpeedPitchChange={setAudioSpeedPitch}
        />

        <VideoSettings
          customVideoPath={customVideoPath}
          onCustomVideoPathChange={setCustomVideoPath}
          isSaving={isSaving}
        />

        <FontSettings
          customFonts={customFonts}
          loadingFonts={loadingFonts}
          onFontUpload={handleFontUpload}
          onDeleteFont={handleDeleteFont}
          defaultFont={defaultFont}
          onDefaultFontChange={setDefaultFont}
        />
      </div>

      <EditProfileDialog
        isOpen={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        editingProfile={editingProfile}
        onSaveEdit={handleSaveEdit}
        channelImage={channelImage}
        onImageUpload={handleImageUpload}
        customFonts={customFonts}
        voices={voices}
        loadingVoices={loadingVoices}
        onEditingProfileChange={setEditingProfile}
      />

      <DeleteProfileDialog
        isOpen={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        profileToDelete={profiles.find(p => p.id === profileToDeleteId) || null}
        onConfirmDelete={() => profileToDeleteId && handleDeleteProfile(profileToDeleteId)}
        imageLoadErrors={imageLoadErrors}
      />

      <CreateProfileDialog
        isOpen={isDialogOpen}
        onOpenChange={(open) => {
          // Store current scroll position
          const scrollPos = window.scrollY;
          setIsDialogOpen(open);
          // Restore scroll position after state update
          requestAnimationFrame(() => {
            window.scrollTo(0, scrollPos);
          });
        }}
        onCreateProfile={(data) => handleCreateProfile(data)}
        channelImage={channelImage}
        onImageUpload={handleImageUpload}
        customFonts={customFonts}
        voices={voices}
        loadingVoices={loadingVoices}
        defaultFont={defaultFont}
      />
    </Card>
  );
};

