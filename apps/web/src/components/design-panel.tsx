'use client';

import * as React from 'react';
import Link from 'next/link';
import { ImagePlus, Lock, Trash2 } from 'lucide-react';
import { PLAN_LIMITS, QR_SIZE_PRESETS, QR_TEMPLATES, isHexColor } from '@qrmaster/core';
import { readImageFile } from '@qrmaster/qr-engine/raster';
import type { PlanId, PlanLimits, QrDesign } from '@qrmaster/types';
import {
  Button,
  Field,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useI18n } from '@/lib/i18n';

interface DesignPanelProps {
  design: QrDesign;
  planId: PlanId;
  planLimits?: PlanLimits;
  onChange: (patch: Partial<QrDesign>) => void;
}

const SIX_DIGIT_FALLBACK = '#000000';

function toPickerHex(hex: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return SIX_DIGIT_FALLBACK;
}

function ColorInput({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  const id = React.useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-hex`}>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={toPickerHex(value)}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-12 shrink-0 rounded-lg bg-transparent"
        />
        <Input
          id={`${id}-hex`}
          dir="ltr"
          value={value}
          maxLength={7}
          spellCheck={false}
          className="font-mono uppercase"
          onChange={(e) => {
            const next = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`;
            onChange(next);
          }}
        />
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ShapeGlyph({ shape }: { shape: string }) {
  switch (shape) {
    case 'dots':
      return <span className="size-3 rounded-full bg-current" />;
    case 'rounded':
      return <span className="size-3 rounded-[4px] bg-current" />;
    case 'classy':
      return <span className="size-3 rounded-[5px] rounded-tl-none rounded-br-none bg-current" />;
    case 'diamond':
      return <span className="size-2.5 rotate-45 rounded-[2px] bg-current" />;
    case 'extra-rounded':
      return <span className="size-3.5 rounded-[6px] bg-current" />;
    case 'dot':
    case 'circle':
      return <span className="size-3.5 rounded-full bg-current" />;
    case 'leaf':
      return <span className="size-3.5 rounded-[7px] rounded-tl-none rounded-br-none bg-current" />;
    case 'square':
    default:
      return <span className="size-3 rounded-[2px] bg-current" />;
  }
}

function OptionPicker<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={option.label}
              title={option.label}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={cn(
                'flex min-w-[3.25rem] flex-col items-center gap-1 rounded-xl border px-2.5 py-2 text-[10px] font-medium transition',
                active
                  ? 'border-primary bg-primary/10 text-primary shadow-sm'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              <ShapeGlyph shape={option.value} />
              <span className="max-w-[4.5rem] truncate">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-4">
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

export function DesignPanel({ design, planId, planLimits, onChange }: DesignPanelProps) {
  const { t } = useI18n();
  const { toast } = useToast();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const limits = planLimits ?? PLAN_LIMITS[planId] ?? PLAN_LIMITS.free;
  const logoLocked = !limits.customLogo;
  const framesLocked = !limits.customFrames;

  const styleOptions = {
    dot: [
      { value: 'square', label: 'Square' },
      { value: 'rounded', label: 'Rounded' },
      { value: 'dots', label: 'Dots' },
      { value: 'classy', label: 'Classy' },
      { value: 'diamond', label: 'Diamond' },
    ],
    corner: [
      { value: 'square', label: 'Square' },
      { value: 'rounded', label: 'Rounded' },
      { value: 'extra-rounded', label: 'Extra round' },
      { value: 'dot', label: 'Dot' },
    ],
    eye: [
      { value: 'square', label: 'Square' },
      { value: 'rounded', label: 'Rounded' },
      { value: 'circle', label: 'Circle' },
      { value: 'leaf', label: 'Leaf' },
    ],
  } as const;

  const onLogoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageFile(file, { maxBytes: 1024 * 1024 });
      onChange({ logoDataUrl: dataUrl });
    } catch (error) {
      const key = error instanceof Error ? error.message : 'error.generic';
      toast({ title: t(key as never), variant: 'error' });
    }
  };

  const applyTemplate = (template: (typeof QR_TEMPLATES)[number]) => {
    const next: Partial<QrDesign> = { ...template.design };
    // Frames are a paid feature; keep them unchanged for free plans.
    if (framesLocked && next.frame && next.frame !== 'none') delete next.frame;
    onChange(next);
  };

  const handleFrameChange = (frame: QrDesign['frame']) => {
    if (framesLocked && frame !== 'none') {
      toast({ title: t('gen.design.proLocked'), variant: 'warning' });
      return;
    }
    onChange({ frame });
  };

  return (
    <div className="space-y-4">
      <Section title={t('gen.design.templates')}>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {QR_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => applyTemplate(template)}
              className="group flex flex-col items-center gap-1.5 rounded-xl border border-border/70 p-2 text-[11px] font-medium text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
            >
              <span
                className="size-7 rounded-lg border border-black/5 shadow-inner transition group-hover:scale-105"
                style={{
                  background: template.design.useGradient
                    ? `linear-gradient(135deg, ${template.design.fgColor}, ${template.design.gradientColor})`
                    : template.design.fgColor,
                  boxShadow: `inset 0 0 0 2px ${template.design.bgColor}`,
                }}
              />
              {t(template.nameKey as never)}
            </button>
          ))}
        </div>
      </Section>

      <Section title={t('gen.step.design')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorInput
            label={t('gen.design.foreground')}
            value={design.fgColor}
            onChange={(value) => onChange({ fgColor: value })}
          />
          <ColorInput
            label={t('gen.design.background')}
            value={design.bgColor}
            onChange={(value) => onChange({ bgColor: value })}
          />
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2.5">
          <span className="text-sm">{t('gen.design.transparent')}</span>
          <Switch
            checked={design.transparentBg}
            onCheckedChange={(checked) => onChange({ transparentBg: checked })}
          />
        </label>

        <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{t('gen.design.gradient')}</span>
            <Switch
              checked={design.useGradient}
              onCheckedChange={(checked) => onChange({ useGradient: checked })}
            />
          </label>
          {design.useGradient ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <ColorInput
                label={t('gen.design.gradientColor')}
                value={design.gradientColor}
                onChange={(value) => onChange({ gradientColor: value })}
              />
              <Field label={t('gen.design.gradientType')} htmlFor="design-gradient-type">
                <Select
                  value={design.gradientType}
                  onValueChange={(value) => onChange({ gradientType: value as QrDesign['gradientType'] })}
                >
                  <SelectTrigger id="design-gradient-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="linear">{t('gen.design.linear')}</SelectItem>
                    <SelectItem value="radial">{t('gen.design.radial')}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          ) : null}
        </div>

        <OptionPicker
          label={t('gen.design.dotStyle')}
          value={design.dotStyle}
          options={styleOptions.dot as unknown as Array<{ value: QrDesign['dotStyle']; label: string }>}
          onChange={(value) => onChange({ dotStyle: value })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <OptionPicker
            label={t('gen.design.cornerStyle')}
            value={design.cornerStyle}
            options={styleOptions.corner as unknown as Array<{ value: QrDesign['cornerStyle']; label: string }>}
            onChange={(value) => onChange({ cornerStyle: value })}
          />
          <OptionPicker
            label={t('gen.design.eyeStyle')}
            value={design.eyeStyle}
            options={styleOptions.eye as unknown as Array<{ value: QrDesign['eyeStyle']; label: string }>}
            onChange={(value) => onChange({ eyeStyle: value })}
          />
        </div>
      </Section>

      <Section title={t('gen.design.frame')}>
        {framesLocked ? (
          <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {t('gen.design.proLocked')}{' '}
              <Link href="/pricing" className="font-semibold underline underline-offset-2">
                {t('common.upgrade')}
              </Link>
            </span>
          </div>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('gen.design.frame')} htmlFor="design-frame">
            <Select value={design.frame} onValueChange={(value) => handleFrameChange(value as QrDesign['frame'])}>
              <SelectTrigger id="design-frame">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('gen.frame.none')}</SelectItem>
                <SelectItem value="simple" disabled={framesLocked}>{t('gen.frame.simple')}</SelectItem>
                <SelectItem value="rounded" disabled={framesLocked}>{t('gen.frame.rounded')}</SelectItem>
                <SelectItem value="bottom-label" disabled={framesLocked}>{t('gen.frame.bottomLabel')}</SelectItem>
                <SelectItem value="top-label" disabled={framesLocked}>{t('gen.frame.topLabel')}</SelectItem>
                <SelectItem value="badge" disabled={framesLocked}>{t('gen.frame.badge')}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('gen.design.label')} htmlFor="design-label" optional={t('common.optional')}>
            <Input
              id="design-label"
              value={design.label}
              maxLength={60}
              disabled={design.frame === 'none'}
              placeholder="Scan me"
              onChange={(e) => onChange({ label: e.target.value })}
            />
          </Field>
          <Field label={t('gen.design.cta')} htmlFor="design-cta" optional={t('common.optional')}>
            <Input
              id="design-cta"
              value={design.ctaText}
              maxLength={40}
              disabled={design.frame === 'none'}
              placeholder="Scan to order"
              onChange={(e) => onChange({ ctaText: e.target.value })}
            />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">{t('gen.design.eccHint')}</p>
      </Section>

      <Section title={t('gen.design.logo')}>
        {logoLocked ? (
          <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {t('gen.design.proLocked')}{' '}
              <Link href="/pricing" className="font-semibold underline underline-offset-2">
                {t('common.upgrade')}
              </Link>
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              {design.logoDataUrl ? (
                <div className="grid size-14 place-items-center overflow-hidden rounded-xl border border-border bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={design.logoDataUrl} alt="" className="max-h-full max-w-full object-contain" />
                </div>
              ) : null}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void onLogoSelected(e)}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="size-4" /> {t('gen.design.logoUpload')}
              </Button>
              {design.logoDataUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange({ logoDataUrl: null })}
                  className="text-destructive"
                >
                  <Trash2 className="size-4" /> {t('gen.design.logoRemove')}
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{t('gen.design.logoHint')}</p>
            {design.logoDataUrl ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <Label htmlFor="design-logo-size">{t('gen.design.logoSize')}</Label>
                  <span className="tabular-nums text-muted-foreground">
                    {Math.round(design.logoSize * 100)}%
                  </span>
                </div>
                <input
                  id="design-logo-size"
                  type="range"
                  min={0.1}
                  max={0.3}
                  step={0.01}
                  value={design.logoSize}
                  onChange={(e) => onChange({ logoSize: Number(e.target.value) })}
                  className="w-full accent-[hsl(var(--primary))]"
                />
              </div>
            ) : null}
          </>
        )}
      </Section>

      <Section title={`${t('gen.design.size')} · ${t('gen.design.ecc')}`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('gen.design.size')} htmlFor="design-size">
            <Select value={String(design.size)} onValueChange={(value) => onChange({ size: Number(value) })}>
              <SelectTrigger id="design-size">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QR_SIZE_PRESETS.map((preset) => (
                  <SelectItem key={preset.size} value={String(preset.size)}>
                    {preset.label} — {preset.size}px
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('gen.design.ecc')} htmlFor="design-ecc">
            <Select
              value={design.errorCorrectionLevel}
              onValueChange={(value) => onChange({ errorCorrectionLevel: value as QrDesign['errorCorrectionLevel'] })}
            >
              <SelectTrigger id="design-ecc">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="L">L — 7%</SelectItem>
                <SelectItem value="M">M — 15%</SelectItem>
                <SelectItem value="Q">Q — 25%</SelectItem>
                <SelectItem value="H">H — 30%</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <Label htmlFor="design-margin">{t('gen.design.margin')}</Label>
            <span className="tabular-nums text-muted-foreground">{design.margin}</span>
          </div>
          <input
            id="design-margin"
            type="range"
            min={0}
            max={8}
            step={1}
            value={design.margin}
            onChange={(e) => onChange({ margin: Number(e.target.value) })}
            className="w-full accent-[hsl(var(--primary))]"
          />
        </div>
      </Section>
    </div>
  );
}

/** True when the hex colour inputs are valid (used to debounce invalid typing). */
export function designColorsValid(design: QrDesign): boolean {
  return (
    isHexColor(design.fgColor) && isHexColor(design.bgColor) && isHexColor(design.gradientColor)
  );
}
