import { X, Film, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { BUSINESS } from '../constants/business';

const VEO_PROMPT = `Cinematic 12-second luxury commercial intro video on obsidian charcoal black background.
0-2s: Slow-motion golden wheat grains, chickpeas, cumin seeds, and groundnut particles drift through warm volumetric amber light.
2-4s: Metallic gold light trails swirl around center revealing space for the Adarsh Traders AT shield logo with subtle metallic reflections.
4-7s: A sleek obsidian-and-gold pedestal rises with warm rim lighting and slow orbiting camera around a floating dark-and-gold visiting card frame.
7-10s: Smooth camera push-in with golden specular light sweep across the card surface surrounded by floating seeds in shallow depth of field.
10-12s: Warm agricultural gold atmosphere fades smoothly for brand headline compositing. No distorted text, ultra-clean 4K commercial studio lighting.`;

export function VeoGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(VEO_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="relative w-full max-w-2xl bg-[#121614] border border-[#d4a948]/30 rounded-xl p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close video guide"
          className="absolute top-4 right-4 p-2 rounded-lg text-[#b8b09c] hover:text-[#f5efe2] hover:bg-white/5 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <Film className="w-6 h-6 text-[#d4a948]" />
          <h2 className="font-display text-2xl text-[#f5efe2]">Cinematic Intro Video Setup</h2>
        </div>

        <p className="text-sm text-[#d4cbb8] leading-relaxed mb-4">
          This platform already runs a real-time 12-second 3D cinematic WebGL intro using your exact original AT shield logo and visiting card textures so every Gujarati word, phone number, and address stays 100% razor-sharp.
        </p>
        <p className="text-sm text-[#b8b09c] leading-relaxed mb-5">
          If you also want to play a pre-rendered Google Veo MP4 background video, generate it externally with the prompt below and save the file to{' '}
          <code className="font-mono text-xs text-[#ecc86e] bg-black/40 px-1.5 py-0.5 rounded">
            public{BUSINESS.assets.optionalIntroVideo}
          </code>
          . The intro player detects that MP4 automatically and composites your crisp original logo and business card on top so no text is ever distorted.
        </p>

        <div className="bg-[#0b0d0c] border border-white/10 rounded-lg p-4 mb-5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-xs font-medium text-[#d4a948]">Recommended Veo Prompt</span>
            <button
              type="button"
              onClick={copyPrompt}
              className="inline-flex items-center gap-1.5 text-xs text-[#f5efe2] hover:text-[#ecc86e] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Prompt'}
            </button>
          </div>
          <pre className="text-xs font-mono text-[#d4cbb8] whitespace-pre-wrap leading-relaxed">
            {VEO_PROMPT}
          </pre>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="gold-button px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
