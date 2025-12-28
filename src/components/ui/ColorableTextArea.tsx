import React, { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react';
import { cn } from "@/lib/utils";

export interface ColorableTextAreaRef {
    applyColor: (color: string) => void;
    clearFormatting: () => void;
}

interface ColorableTextAreaProps {
    value: string;
    colors?: Record<number, string>; // New prop: word index -> color
    onChange: (value: string, colors: Record<number, string>) => void;
    className?: string;
    placeholder?: string;
    disabled?: boolean;
    hideToolbar?: boolean;
}

const COLORS = [
    { name: 'Yellow', value: '#fdfe00' },
    { name: 'Green', value: '#05ff00' },
    { name: 'Blue', value: '#02fefd' },
    { name: 'Pink', value: '#fd02e6' },
    { name: 'Red', value: '#f83b39' },
    { name: 'Orange', value: '#fe8114' },
    { name: 'Teal', value: '#00ff9b' },
];

// Helper to convert text + colors map to HTML
const textToColoredHtml = (text: string, colors: Record<number, string>): string => {
    if (!text) return '';
    if (!colors || Object.keys(colors).length === 0) {
        // No colors, just escape HTML and preserve whitespace
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\n/g, '<br>');
    }

    // Split by whitespace, preserving the whitespace
    const parts: string[] = [];
    const regex = /(\s+)/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index)); // word
        }
        parts.push(match[0]); // whitespace
        lastIndex = match.index + match[0].length;
    }
    if (lastIndex < text.length) {
        parts.push(text.slice(lastIndex));
    }

    // Build HTML
    let wordIndex = 0;
    const htmlParts = parts.map(part => {
        // Check if this part is whitespace
        if (/^\s+$/.test(part)) {
            // Preserve whitespace: convert newlines to <br>, spaces to &nbsp; or just space
            return part.replace(/\n/g, '<br>').replace(/ /g, ' ');
        } else {
            // This is a word
            const color = colors[wordIndex];
            wordIndex++;
            const escapedWord = part
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            if (color) {
                return `<span style="color: ${color}" data-color="${color}">${escapedWord}</span>`;
            }
            return escapedWord;
        }
    });

    return htmlParts.join('');
};

export const ColorableTextArea = forwardRef<ColorableTextAreaRef, ColorableTextAreaProps>(
    ({ value, colors: colorsProp, onChange, className, placeholder, disabled, hideToolbar }, ref) => {
        const editorRef = useRef<HTMLDivElement>(null);
        const [isFocused, setIsFocused] = useState(false);
        const lastRestoredValue = useRef<string>('');
        const lastRestoredColors = useRef<string>('');

        // Initialize/restore content with colors when value or colors change
        useEffect(() => {
            if (!editorRef.current) return;

            const currentEditorText = editorRef.current.innerText;
            const colorsKey = JSON.stringify(colorsProp || {});

            // Case 1: Value is empty, clear the editor
            if (value === '' && currentEditorText.trim() !== '') {
                editorRef.current.innerHTML = '';
                lastRestoredValue.current = '';
                lastRestoredColors.current = '';
                return;
            }

            // Case 2: Value has changed externally (from outside user input)
            // Detect this by checking if value differs from what we last restored
            // AND the current editor text doesn't match the new value
            const valueChanged = lastRestoredValue.current !== value;
            const editorMatchesNew = currentEditorText.trim() === value.trim();

            // If value changed and editor doesn't already have the new value, update it
            if (value && valueChanged && !editorMatchesNew) {
                console.log('[ColorableTextArea] Updating content from external value change');
                const html = textToColoredHtml(value, colorsProp || {});
                editorRef.current.innerHTML = html;
                lastRestoredValue.current = value;
                lastRestoredColors.current = colorsKey;
            }
            // Also update if editor is empty but we have a value
            else if (value && currentEditorText.trim() === '') {
                const html = textToColoredHtml(value, colorsProp || {});
                editorRef.current.innerHTML = html;
                lastRestoredValue.current = value;
                lastRestoredColors.current = colorsKey;
            }
        }, [value, colorsProp]);

        const handleInput = () => {
            if (!editorRef.current || disabled) return;

            const text = editorRef.current.innerText;
            const colors = extractColors();
            lastRestoredValue.current = text;
            lastRestoredColors.current = JSON.stringify(colors);
            onChange(text, colors);
        };

        const extractColors = (): Record<number, string> => {
            if (!editorRef.current) return {};

            const colorMap: Record<number, string> = {};
            let wordIndex = 0;

            const traverse = (node: Node, currentColor: string | null) => {
                if (node.nodeType === Node.TEXT_NODE) {
                    const text = node.textContent || '';
                    // Split by whitespace to count words
                    const words = text.split(/\s+/);

                    words.forEach((word) => {
                        if (word.trim()) {
                            if (currentColor) {
                                colorMap[wordIndex] = currentColor;
                            }
                            wordIndex++;
                        }
                    });
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                    const element = node as HTMLElement;
                    const styleColor = element.style.color;
                    const dataColor = element.getAttribute('data-color');
                    const nextColor = dataColor || (styleColor ? rgbToHex(styleColor) : currentColor);

                    element.childNodes.forEach(child => traverse(child, nextColor));
                }
            };

            traverse(editorRef.current, null);
            return colorMap;
        };

        // Helper to convert rgb() to hex
        const rgbToHex = (rgb: string) => {
            if (rgb.startsWith('#')) return rgb;
            const rgbMatch = rgb.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
            if (!rgbMatch) return null;
            const r = parseInt(rgbMatch[1]);
            const g = parseInt(rgbMatch[2]);
            const b = parseInt(rgbMatch[3]);
            return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
        };

        const applyColor = (color: string) => {
            if (disabled) return;

            const selection = window.getSelection();
            if (!selection || !selection.rangeCount) return;

            const range = selection.getRangeAt(0);

            // Check if selection is inside the editor
            if (!editorRef.current?.contains(range.commonAncestorContainer)) return;

            try {
                document.execCommand('styleWithCSS', false, 'true');
                document.execCommand('foreColor', false, color);
            } catch (e) {
                console.error("Color application failed", e);
            }

            handleInput(); // Trigger update
        };

        const clearFormatting = () => {
            if (disabled || !editorRef.current) return;

            // Get the plain text content
            const plainText = editorRef.current.innerText;

            // Reset the HTML to plain text (no color spans)
            editorRef.current.innerHTML = textToColoredHtml(plainText, {});

            // Update the refs
            lastRestoredValue.current = plainText;
            lastRestoredColors.current = '{}';

            // Notify parent with empty colors
            onChange(plainText, {});
        };

        useImperativeHandle(ref, () => ({
            applyColor,
            clearFormatting
        }));

        return (
            <div className={cn("flex flex-col min-h-0", className, disabled && "opacity-50 pointer-events-none")}>
                {!hideToolbar && (
                    <div className="flex flex-wrap gap-1 p-1 bg-secondary/20 rounded-t-md border border-b-0 border-white/10 shrink-0">
                        {COLORS.map((color) => (
                            <button
                                key={color.value}
                                onClick={() => applyColor(color.value)}
                                className="w-6 h-6 rounded-sm border border-white/20 hover:scale-110 transition-transform"
                                style={{ backgroundColor: color.value }}
                                title={color.name}
                                type="button"
                                disabled={disabled}
                            />
                        ))}
                        <button
                            onClick={clearFormatting}
                            className="px-2 text-xs text-muted-foreground hover:text-white"
                            type="button"
                            disabled={disabled}
                        >
                            Clear
                        </button>
                    </div>
                )}
                <div
                    ref={editorRef}
                    contentEditable={!disabled}
                    onInput={handleInput}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    className={cn(
                        "flex-1 min-h-[150px] w-full bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 overflow-y-auto",
                        !hideToolbar && "rounded-b-md border border-input",
                        hideToolbar && "rounded-md",
                        "whitespace-pre-wrap"
                    )}
                    style={{ outline: 'none' }}
                />
                {!value && !isFocused && (
                    <div className="absolute top-[10px] left-4 text-muted-foreground pointer-events-none">
                        {placeholder}
                    </div>
                )}
            </div>
        );
    }
);

ColorableTextArea.displayName = "ColorableTextArea";
