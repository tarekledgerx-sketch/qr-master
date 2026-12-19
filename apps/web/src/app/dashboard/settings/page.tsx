'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  KeyRound,
  Languages,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Save,
  ShieldAlert,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { passwordSchema, profileSchema, firstIssue } from '@qrmaster/validation';
import type { MessageKey } from '@qrmaster/core';
import type { Locale, ThemePreference } from '@qrmaster/types';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  cn,
  useToast,
} from '@qrmaster/ui';
import { useAuth } from '@/lib/auth';
import { useDashboard } from '@/lib/dashboard-context';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

const THEMES: Array<{ value: ThemePreference; labelKey: MessageKey; icon: React.ComponentType<{ className?: string }> }> = [
  { value: 'light', labelKey: 'common.theme.light', icon: Sun },
  { value: 'dark', labelKey: 'common.theme.dark', icon: Moon },
  { value: 'system', labelKey: 'common.theme.system', icon: Monitor },
];

const LANGUAGES: Array<{ value: Locale; label: string }> = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'العربية' },
];

function describeAgent(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return 'Microsoft Edge';
  if (/OPR\//.test(ua)) return 'Opera';
  if (/Chrome\//.test(ua)) return 'Chrome';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Web browser';
}

export default function SettingsPage() {
  const { t, locale, setLocale } = useI18n();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const { user, mode, updateProfile, changePassword, resendVerification, signOut, deleteAccount } = useAuth();
  const { planId, refresh } = useDashboard();

  /* --------------------------------- profile -------------------------------- */
  const [fullName, setFullName] = React.useState(user?.fullName ?? '');
  const [avatarUrl, setAvatarUrl] = React.useState(user?.avatarUrl ?? '');
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [savingProfile, setSavingProfile] = React.useState(false);

  React.useEffect(() => {
    setFullName(user?.fullName ?? '');
    setAvatarUrl(user?.avatarUrl ?? '');
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const profileDirty = fullName.trim() !== (user?.fullName ?? '') || avatarUrl.trim() !== (user?.avatarUrl ?? '');

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileError(null);
    const parsed = profileSchema.safeParse({
      fullName: fullName.trim(),
      avatarUrl: avatarUrl.trim(),
      locale,
    });
    if (!parsed.success) {
      setProfileError(firstIssue(parsed.error));
      return;
    }
    setSavingProfile(true);
    try {
      const result = await updateProfile({
        fullName: parsed.data.fullName,
        avatarUrl: parsed.data.avatarUrl || null,
        locale: parsed.data.locale,
      });
      if (!result.ok) {
        setProfileError(result.error);
        return;
      }
      toast({ title: t('settings.saved'), variant: 'success' });
      void refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  /* -------------------------------- password -------------------------------- */
  const [currentPw, setCurrentPw] = React.useState('');
  const [newPw, setNewPw] = React.useState('');
  const [confirmPw, setConfirmPw] = React.useState('');
  const [pwError, setPwError] = React.useState<string | null>(null);
  const [savingPw, setSavingPw] = React.useState(false);

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPwError(null);
    if (!currentPw) {
      setPwError('validation.required');
      return;
    }
    const parsed = passwordSchema.safeParse(newPw);
    if (!parsed.success) {
      setPwError(firstIssue(parsed.error));
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('validation.passwordMatch');
      return;
    }
    setSavingPw(true);
    try {
      const result = await changePassword(currentPw, newPw);
      if (!result.ok) {
        setPwError(result.error);
        return;
      }
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      toast({ title: t('settings.passwordChanged'), variant: 'success' });
    } finally {
      setSavingPw(false);
    }
  };

  /* ------------------------------- verification ------------------------------ */
  const [sendingVerify, setSendingVerify] = React.useState(false);
  const [verifySent, setVerifySent] = React.useState(false);

  const sendVerification = async () => {
    if (!user?.email) return;
    setSendingVerify(true);
    try {
      const result = await resendVerification(user.email);
      if (result.ok) {
        setVerifySent(true);
        toast({ title: t('auth.verify.sent'), variant: 'success' });
      } else {
        toast({ title: t(result.error as MessageKey), variant: 'error' });
      }
    } finally {
      setSendingVerify(false);
    }
  };

  /* --------------------------------- session -------------------------------- */
  const [signingOut, setSigningOut] = React.useState(false);
  const signOutAll = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.replace('/login');
    } finally {
      setSigningOut(false);
    }
  };

  /* ------------------------------- delete account ---------------------------- */
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteConfirm, setDeleteConfirm] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const confirmDelete = async () => {
    if (deleteConfirm !== 'DELETE') return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await deleteAccount();
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      toast({ title: t('settings.deleteAccountDone'), variant: 'success' });
      setDeleteOpen(false);
      router.replace('/');
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;

  const roleLabel = user.role === 'super_admin' ? 'Super admin' : user.role === 'admin' ? 'Admin' : t('common.free');
  const initial = (user.fullName || user.email || '?').slice(0, 1).toUpperCase();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{t('settings.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('settings.subtitle')}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {/* Profile */}
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-2">
              <UserIcon className="size-4 text-primary" />
              <h3 className="text-base font-bold">{t('settings.profile')}</h3>
            </div>
            <p className="-mt-3 mb-5 text-sm text-muted-foreground">{t('settings.profileHint')}</p>

            <form onSubmit={saveProfile} className="space-y-4" noValidate>
              <div className="flex items-center gap-4">
                {avatarUrl.trim() && /^https?:\/\//i.test(avatarUrl.trim()) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl.trim()}
                    alt=""
                    className="size-16 rounded-2xl border border-border object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="grid size-16 place-items-center rounded-2xl bg-primary/10 text-xl font-bold text-primary">
                    {initial}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold">{user.fullName || user.email}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">{t(`plan.${planId}` as MessageKey)}</Badge>
                    <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                      {user.emailVerified ? (
                        <>
                          <BadgeCheck className="size-3" /> {t('settings.emailVerified')}
                        </>
                      ) : (
                        t('settings.emailUnverified')
                      )}
                    </Badge>
                  </div>
                </div>
              </div>

              {profileError ? (
                <Alert variant="destructive">
                  <AlertDescription>{t(profileError as MessageKey)}</AlertDescription>
                </Alert>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t('settings.fullName')}
                  htmlFor="settings-fullname"
                  error={profileError && /fullName|tooLong|required/.test(profileError) ? t(profileError as MessageKey) : null}
                >
                  <Input
                    id="settings-fullname"
                    value={fullName}
                    maxLength={80}
                    autoComplete="name"
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </Field>
                <Field label={t('auth.email')} htmlFor="settings-email">
                  <Input id="settings-email" value={user.email} readOnly disabled dir="ltr" />
                </Field>
              </div>

              <Field
                label={t('settings.avatarUrl')}
                htmlFor="settings-avatar"
                optional={t('common.optional')}
                hint={t('settings.avatarHint')}
              >
                <Input
                  id="settings-avatar"
                  type="url"
                  dir="ltr"
                  inputMode="url"
                  placeholder="https://example.com/avatar.png"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                />
              </Field>

              {!user.emailVerified && mode === 'cloud' ? (
                <Alert variant="warning">
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                    <span>{t('settings.emailUnverified')}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void sendVerification()}
                      disabled={sendingVerify || verifySent}
                    >
                      {sendingVerify ? <Loader2 className="size-3.5 animate-spin" /> : null}
                      {t(verifySent ? 'auth.verify.sent' : 'settings.verifyNow')}
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="flex justify-end">
                <Button type="submit" disabled={!profileDirty || savingProfile}>
                  {savingProfile ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  {t('common.save')}
                </Button>
              </div>
            </form>
          </Card>

          {/* Preferences */}
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-2">
              <Languages className="size-4 text-primary" />
              <h3 className="text-base font-bold">{t('common.theme')} &amp; {t('common.language')}</h3>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <p className="mb-2.5 text-sm font-medium">{t('common.theme')}</p>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('common.theme')}>
                  {THEMES.map((item) => {
                    const active = theme === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setTheme(item.value)}
                        className={cn(
                          'flex flex-col items-center gap-2 rounded-xl border px-2 py-3 text-xs font-medium transition',
                          active
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                        )}
                      >
                        <item.icon className="size-4" />
                        {t(item.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-2.5 text-sm font-medium">{t('common.language')}</p>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('common.language')}>
                  {LANGUAGES.map((item) => {
                    const active = locale === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setLocale(item.value)}
                        className={cn(
                          'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium transition',
                          active
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                        )}
                      >
                        {active ? <Check className="size-4" /> : null}
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          {/* Password */}
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              <h3 className="text-base font-bold">{t('settings.changePassword')}</h3>
            </div>
            <form onSubmit={savePassword} className="space-y-4" noValidate>
              {pwError ? (
                <Alert variant="destructive">
                  <AlertDescription>{t(pwError as MessageKey)}</AlertDescription>
                </Alert>
              ) : null}
              <Field label={t('settings.currentPassword')} htmlFor="pw-current">
                <Input
                  id="pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('settings.newPassword')} htmlFor="pw-new" hint={t('auth.password')}>
                  <Input
                    id="pw-new"
                    type="password"
                    autoComplete="new-password"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                  />
                </Field>
                <Field label={t('auth.confirmPassword')} htmlFor="pw-confirm">
                  <Input
                    id="pw-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                  />
                </Field>
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={savingPw || !currentPw || !newPw || !confirmPw}>
                  {savingPw ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
                  {t('settings.changePassword')}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Side column */}
        <div className="space-y-6">
          {/* Sessions */}
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold">{t('settings.sessions')}</h3>
            <p className="mb-4 text-xs leading-relaxed text-muted-foreground">{t('settings.sessionsHint')}</p>
            <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/30 p-3.5">
              <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Monitor className="size-4" />
                <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full border-2 border-background bg-emerald-500" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{describeAgent()}</p>
                <p className="text-[11px] text-muted-foreground">
                  {mode === 'cloud' ? 'Supabase Auth' : t('common.localMode')} · {t('common.active')}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={() => void signOutAll()}
              disabled={signingOut}
            >
              {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
              {t('settings.signOutAll')}
            </Button>
          </Card>

          {/* Account info */}
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold">{t('settings.profile')}</h3>
            <dl className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">{t('settings.role')}</dt>
                <dd className="font-medium">{roleLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">{t('billing.currentPlan')}</dt>
                <dd className="font-medium">{t(`plan.${planId}` as MessageKey)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">{t('common.created')}</dt>
                <dd className="font-medium">{new Date(user.createdAt).toLocaleDateString()}</dd>
              </div>
            </dl>
          </Card>

          {/* Danger zone */}
          <Card className="border-destructive/30 p-5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-destructive">
              <ShieldAlert className="size-4" /> {t('settings.dangerZone')}
            </h3>
            <p className="mb-4 text-xs leading-relaxed text-muted-foreground">{t('settings.deleteAccountHint')}</p>
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => {
                setDeleteConfirm('');
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              <Trash2 className="size-4" /> {t('settings.deleteAccount')}
            </Button>
          </Card>
        </div>
      </div>

      <Dialog open={deleteOpen} onOpenChange={(open) => !deleting && setDeleteOpen(open)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" /> {t('settings.deleteAccount')}
            </DialogTitle>
            <DialogDescription>{t('settings.deleteAccountHint')}</DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <Alert variant="destructive">
              <AlertDescription>{t(deleteError as MessageKey)}</AlertDescription>
            </Alert>
          ) : null}
          <Field label={t('settings.deleteAccountConfirm')} htmlFor="delete-confirm">
            <Input
              id="delete-confirm"
              autoComplete="off"
              dir="ltr"
              placeholder="DELETE"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void confirmDelete()}
              disabled={deleting || deleteConfirm !== 'DELETE'}
            >
              {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              {t('settings.deleteAccount')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
