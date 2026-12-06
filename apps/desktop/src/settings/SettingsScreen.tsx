/**
 * Settings (UI design note, section 5, screen 9). Stage 1 builds the parts
 * the user asked to review: appearance (the built-in themes with a preview
 * of each, light or dark, and a custom theme on top, section 11), the
 * interface language, how long an idle session waits before it archives
 * itself (section 4.11), and the desktop pet's mode and avatar (section 6).
 * The other settings arrive with their stages.
 */

import { useId, useMemo, type ReactNode } from "react";
import { Check, FolderOpen, RotateCcw } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { localizedText } from "@nl/avatar-skill/format";
import type { Mode } from "@nl/tokens";
import { THEME_NAMES, type Appearance, type ModeChoice } from "../app/appearance";
import type { CustomThemes } from "../app/native";
import { avatarFileUrl, checkAvatar, type AvatarList, type AvatarProblem } from "../avatars/avatars";
import { formatSpan } from "../conversation/format";
import {
  ARCHIVE_THRESHOLDS,
  CACHE_LIFETIMES,
  CONTEXT_LENGTHS,
  IDLE_LIMITS,
  clampArchiveThreshold,
  formatTokens,
  parseArchiveThreshold,
  parseCacheLifetime,
  parseContextLength,
  parseIdleLimit,
  type IdleLimit,
} from "../conversation/idleLimit";
import { useI18n } from "../i18n/I18n";
import { LOCALE_NAMES, type Locale } from "../i18n/messages";
import { canShowLive2D, type PetMode, type PetPrefs } from "../pet/look";
import { Avatar } from "../ui/Avatar";
import { Button } from "@nl/ui/Button";
import { Switch } from "@nl/ui/Switch";
import { version as VERSION } from "../../package.json";
import type { MorePrefs } from "./prefs";
import styles from "./SettingsScreen.module.css";

/** The command that adds the nl-avatar skill (skills/nl-avatar) to an agent such as Claude Code or Codex. */
export const SKILL_COMMAND = "npx skills add NaiLongMeow/NL --skill nl-avatar";

interface Props {
  appearance: Appearance;
  /** The mode in use, which the theme previews show. */
  mode: Mode;
  onAppearance: (appearance: Appearance) => void;
  /** The custom theme files, or null outside the desktop app. */
  custom: CustomThemes | null;
  onReloadCustom: () => void;
  onOpenCustomFolder: () => void;
  idleLimit: IdleLimit;
  onIdleLimit: (limit: IdleLimit) => void;
  /** Whether messages that arrive while NL is in the background may become system notifications. */
  notifyMessages: boolean;
  onNotifyMessages: (on: boolean) => void;
  pet: PetPrefs;
  onPet: (prefs: PetPrefs) => void;
  /** The installed avatars, or null outside the desktop app. */
  avatars: AvatarList | null;
  onReloadAvatars: () => void;
  onOpenAvatarsFolder: () => void;
  onOpenRuntimeFolder: () => void;
  /** Opens the first-run walkthrough again (a demonstration until sign-in exists). */
  onSignOut: () => void;
  prefs: MorePrefs;
  onPrefs: (prefs: MorePrefs) => void;
  developerDetails: boolean;
  onDeveloperDetails: (on: boolean) => void;
  /** Whether NL starts at login, or null outside the desktop app. */
  autostart: boolean | null;
  onAutostart: (on: boolean) => void;
  clickThrough: boolean;
  onClickThrough: (on: boolean) => void;
}

/** A row of mutually exclusive choices (Radix ToggleGroup: arrow keys move between them). */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      className={styles.choice}
      aria-label={label}
      value={value}
      onValueChange={(next) => next && onChange(next as T)}
    >
      {options.map(([option, text]) => (
        <ToggleGroup.Item key={option} value={option} className={styles.choiceItem}>
          {text}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A miniature window in a theme's colors: the attributes on the card choose the theme for it. */
function ThemePreview() {
  return (
    <span className={styles.preview} aria-hidden>
      <span className={styles.previewSidebar}>
        <i />
        <i />
        <i />
      </span>
      <span className={styles.previewMain}>
        <span className={styles.previewUser} />
        <span className={styles.previewCharacter} />
        <span className={styles.previewButton} />
      </span>
    </span>
  );
}

export function SettingsScreen({
  appearance,
  mode,
  onAppearance,
  custom,
  onReloadCustom,
  onOpenCustomFolder,
  idleLimit,
  onIdleLimit,
  notifyMessages,
  onNotifyMessages,
  pet,
  onPet,
  avatars,
  onReloadAvatars,
  onOpenAvatarsFolder,
  onOpenRuntimeFolder,
  onSignOut,
  prefs,
  onPrefs,
  developerDetails,
  onDeveloperDetails,
  autostart,
  onAutostart,
  clickThrough,
  onClickThrough,
}: Props) {
  const { t, locale, setLocale } = useI18n();
  const more = t.settings.more;
  const themeLabel = useId();
  const customLabel = useId();
  const modeOptions: ReadonlyArray<readonly [ModeChoice, string]> = [
    ["system", t.settings.modes.system],
    ["light", t.settings.modes.light],
    ["dark", t.settings.modes.dark],
  ];
  const localeOptions = (Object.keys(LOCALE_NAMES) as Locale[]).map((option) => [option, LOCALE_NAMES[option]] as const);
  const idleOptions = IDLE_LIMITS.map((limit) => [String(limit), limit === "auto" ? t.settings.idleAuto : formatSpan(limit, t)] as const);
  const contextOptions = CONTEXT_LENGTHS.map((tokens) => [String(tokens), formatTokens(tokens)] as const);
  const thresholdOptions = ARCHIVE_THRESHOLDS.filter((tokens) => tokens <= prefs.contextLength).map(
    (tokens) => [String(tokens), formatTokens(tokens)] as const,
  );
  const cacheOptions = CACHE_LIFETIMES.map((minutes) => [String(minutes), formatSpan(minutes, t)] as const);

  return (
    <main className={styles.screen} aria-label={t.settings.title}>
      <div className={styles.column}>
        <Section title={t.settings.appearance}>
          <h3 id={themeLabel} className={styles.label}>
            {t.settings.theme}
          </h3>
          <div className={styles.themes} role="radiogroup" aria-labelledby={themeLabel}>
            {THEME_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={appearance.theme === name}
                className={styles.theme}
                data-theme={name}
                data-mode={mode}
                onClick={() => onAppearance({ ...appearance, theme: name })}
              >
                <ThemePreview />
                <span className={styles.themeName}>
                  {appearance.theme === name && <Check aria-hidden />}
                  {t.settings.themes[name]}
                </span>
              </button>
            ))}
          </div>

          <h3 className={styles.label}>{t.settings.mode}</h3>
          <Choice
            label={t.settings.mode}
            value={appearance.mode}
            options={modeOptions}
            onChange={(next) => onAppearance({ ...appearance, mode: next })}
          />

          <h3 id={customLabel} className={styles.label}>
            {t.settings.custom}
          </h3>
          <p className={styles.hint}>{t.settings.customHint}</p>
          {custom === null ? (
            <p className={styles.hint}>{t.settings.customDesktopOnly}</p>
          ) : (
            <>
              <div className={styles.customList} role="radiogroup" aria-labelledby={customLabel}>
                {[{ file: null, name: t.settings.customNone, problem: null }, ...custom.themes].map((theme) => (
                  <label key={theme.file ?? ""} className={styles.customItem} data-problem={theme.problem ?? undefined}>
                    <input
                      type="radio"
                      name="custom-theme"
                      checked={appearance.custom === theme.file}
                      disabled={theme.problem !== null}
                      onChange={() => onAppearance({ ...appearance, custom: theme.file })}
                    />
                    <span>{theme.name}</span>
                    {theme.problem && <span className={styles.problem}>{t.settings.customProblem[theme.problem]}</span>}
                  </label>
                ))}
              </div>
              {custom.themes.length === 0 && <p className={styles.hint}>{t.settings.customEmpty}</p>}
              <div className={styles.customActions}>
                <Button size="sm" icon={<FolderOpen />} onClick={onOpenCustomFolder}>
                  {t.settings.customFolder}
                </Button>
                <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={onReloadCustom}>
                  {t.settings.customReload}
                </Button>
              </div>
              <code className={styles.folder}>{custom.folder}</code>
            </>
          )}
        </Section>

        <Section title={t.screens.account.title}>
          <p className={styles.hint}>{t.screens.account.signedIn("me@example.org", "nl.example.org")}</p>
          <div className={styles.buttons}>
            <Button size="sm" onClick={onSignOut}>
              {t.screens.account.signOut}
            </Button>
            <Button size="sm">{t.screens.account.export}</Button>
            <Button size="sm" variant="danger">
              {t.screens.account.delete}
            </Button>
          </div>
        </Section>

        <Section title={t.settings.language}>
          <Choice label={t.settings.language} value={locale} options={localeOptions} onChange={setLocale} />
          <h3 className={styles.label}>{more.replyLanguage}</h3>
          <Choice
            label={more.replyLanguage}
            value={prefs.replyLanguage}
            options={[["interface", more.sameAsInterface] as const, ...localeOptions]}
            onChange={(replyLanguage) => onPrefs({ ...prefs, replyLanguage })}
          />
        </Section>

        <Section title={t.settings.sessions}>
          <h3 className={styles.label}>{t.settings.idleLimit}</h3>
          <Choice
            label={t.settings.idleLimit}
            value={String(idleLimit)}
            options={idleOptions}
            onChange={(next) => onIdleLimit(parseIdleLimit(next))}
          />
          <p className={styles.hint}>{t.settings.idleHint}</p>
          <h3 className={styles.label}>{more.contextLength}</h3>
          <Choice
            label={more.contextLength}
            value={String(prefs.contextLength)}
            options={contextOptions}
            onChange={(next) => {
              const contextLength = parseContextLength(next);
              const archiveThreshold = clampArchiveThreshold(prefs.archiveThreshold, contextLength);
              onPrefs({ ...prefs, contextLength, archiveThreshold });
            }}
          />
          <p className={styles.hint}>{more.contextLengthHint}</p>
          <h3 className={styles.label}>{more.archiveThreshold}</h3>
          <Choice
            label={more.archiveThreshold}
            value={String(prefs.archiveThreshold)}
            options={thresholdOptions}
            onChange={(next) =>
              onPrefs({ ...prefs, archiveThreshold: parseArchiveThreshold(next, prefs.contextLength) })
            }
          />
          <p className={styles.hint}>{more.archiveThresholdHint}</p>
          <h3 className={styles.label}>{more.cacheLifetime}</h3>
          <Choice
            label={more.cacheLifetime}
            value={String(prefs.cacheLifetimeMinutes)}
            options={cacheOptions}
            onChange={(next) => onPrefs({ ...prefs, cacheLifetimeMinutes: parseCacheLifetime(next) })}
          />
          <p className={styles.hint}>{more.cacheLifetimeHint}</p>
          <h3 className={styles.label}>{more.whileWorking}</h3>
          <Choice
            label={more.whileWorking}
            value={prefs.whileWorking}
            options={[
              ["cut-in", more.whileWorkingOptions["cut-in"]],
              ["wait", more.whileWorkingOptions.wait],
            ]}
            onChange={(whileWorking) => onPrefs({ ...prefs, whileWorking })}
          />
          <h3 className={styles.label}>{more.defaultView}</h3>
          <Choice
            label={more.defaultView}
            value={prefs.defaultView}
            options={[
              ["chat", more.views.chat],
              ["full", more.views.full],
            ]}
            onChange={(defaultView) => onPrefs({ ...prefs, defaultView })}
          />
          <Switch label={more.memoryTips} checked={prefs.memoryTips} onChange={(memoryTips) => onPrefs({ ...prefs, memoryTips })} />
          <Switch label={more.developerDetails} checked={developerDetails} onChange={onDeveloperDetails} />
        </Section>

        <Section title={t.settings.notifications.title}>
          <Switch label={t.settings.notifications.messages} checked={notifyMessages} onChange={onNotifyMessages} />
          <p className={styles.hint}>{t.settings.notifications.hint}</p>
          <Switch
            label={more.quietHours}
            checked={prefs.quietHours.on}
            onChange={(on) => onPrefs({ ...prefs, quietHours: { ...prefs.quietHours, on } })}
          />
          {prefs.quietHours.on && (
            <div className={styles.times}>
              <label>
                {more.quietFrom}
                <input
                  type="time"
                  value={prefs.quietHours.from}
                  onChange={(event) => event.target.value && onPrefs({ ...prefs, quietHours: { ...prefs.quietHours, from: event.target.value } })}
                />
              </label>
              <label>
                {more.quietTo}
                <input
                  type="time"
                  value={prefs.quietHours.to}
                  onChange={(event) => event.target.value && onPrefs({ ...prefs, quietHours: { ...prefs.quietHours, to: event.target.value } })}
                />
              </label>
            </div>
          )}
          <p className={styles.hint}>{more.quietHint}</p>
          <h3 className={styles.label}>{more.proactive}</h3>
          <Choice
            label={more.proactive}
            value={prefs.proactive}
            options={[
              ["off", more.proactiveOptions.off],
              ["few", more.proactiveOptions.few],
              ["more", more.proactiveOptions.more],
            ]}
            onChange={(proactive) => onPrefs({ ...prefs, proactive })}
          />
        </Section>

        <Section title={more.voice}>
          <label className={styles.field}>
            <span className={styles.label}>{more.microphone}</span>
            <select className={styles.select} value={prefs.microphone} onChange={(event) => onPrefs({ ...prefs, microphone: event.target.value })}>
              <option value="default">{more.microphones.default}</option>
              <option value="builtin">{more.microphones.builtin}</option>
            </select>
          </label>
          <Switch label={more.voiceReplies} checked={prefs.voiceReplies} onChange={(voiceReplies) => onPrefs({ ...prefs, voiceReplies })} />
          <p className={styles.hint}>{more.voiceHint}</p>
        </Section>

        <PetSection
          pet={pet}
          onPet={onPet}
          avatars={avatars}
          onReload={onReloadAvatars}
          onOpenFolder={onOpenAvatarsFolder}
          onOpenRuntimeFolder={onOpenRuntimeFolder}
        >
          <h3 className={styles.label}>{more.size}</h3>
          <Choice
            label={more.size}
            value={pet.size}
            options={(["small", "medium", "large"] as const).map((size) => [size, t.pet.menu.sizes[size]] as const)}
            onChange={(size) => onPet({ ...pet, size })}
          />
          {autostart === null ? (
            <p className={styles.hint}>{more.autostartDesktopOnly}</p>
          ) : (
            <Switch label={more.autostart} checked={autostart} onChange={onAutostart} />
          )}
          <Switch label={more.clickThrough} checked={clickThrough} onChange={onClickThrough} />
          <p className={styles.hint}>{more.clickThroughHint}</p>
        </PetSection>

        <Section title={more.breaks}>
          <Choice
            label={more.breaks}
            value={prefs.breaks}
            options={[
              ["off", more.breakOptions.off],
              ["60", more.breakOptions["60"]],
              ["120", more.breakOptions["120"]],
            ]}
            onChange={(breaks) => onPrefs({ ...prefs, breaks })}
          />
          <p className={styles.hint}>{more.breaksHint}</p>
        </Section>

        <Section title={more.minors}>
          <p className={styles.hint}>{more.minorsHint}</p>
        </Section>

        <Section title={more.about}>
          <p className={styles.hint}>
            {more.version(VERSION)} · {more.gateway("nl.example.org")}
          </p>
          <div className={styles.buttons}>
            <Button size="sm" variant="ghost">
              {more.licenses}
            </Button>
            <Button size="sm" variant="ghost">
              {more.terms}
            </Button>
            <Button size="sm" variant="ghost">
              {more.privacy}
            </Button>
          </div>
        </Section>
      </div>
    </main>
  );
}

/**
 * The desktop pet (UI design note, section 6): light or Live2D mode, the
 * avatar for that mode, the avatars folder, and how to have an AI agent
 * import art with the nl-avatar skill. In Live2D mode without a runtime it
 * says where the user installs one, since NL never ships it.
 */
function PetSection({
  pet,
  onPet,
  avatars,
  onReload,
  onOpenFolder,
  onOpenRuntimeFolder,
  children,
}: {
  pet: PetPrefs;
  onPet: (prefs: PetPrefs) => void;
  avatars: AvatarList | null;
  onReload: () => void;
  onOpenFolder: () => void;
  onOpenRuntimeFolder: () => void;
  /** The pet window's own settings, after the avatar. */
  children: ReactNode;
}) {
  const { t, locale } = useI18n();
  const texts = t.settings.pet;
  const avatarLabel = useId();
  const checked = useMemo(() => avatars?.avatars.map(checkAvatar) ?? [], [avatars]);
  const mode = pet.mode;
  const chosen = mode === "light" ? pet.light : pet.live2d;
  const choose = (key: string | null) => onPet(mode === "light" ? { ...pet, light: key } : { ...pet, live2d: key });
  // Broken avatars show in both lists, so that the user learns what is wrong with them.
  // Light mode shows an avatar's code or its images (pet/look.ts).
  const listed = checked.filter((avatar) => !avatar.manifest || (mode === "light" ? avatar.manifest.code || avatar.manifest.light : avatar.manifest.live2d));
  const modeOptions: ReadonlyArray<readonly [PetMode, string]> = [
    ["light", texts.modes.light],
    ["live2d", texts.modes.live2d],
  ];
  const live2d = avatars?.live2d ?? "no-runtime";
  const problemText = (problem: AvatarProblem) =>
    problem.kind === "pack"
      ? texts.problem[problem.problem]
      : problem.kind === "folder"
        ? texts.folderProblem(problem.id)
        : texts.manifestProblem(problem.issue.at || "avatar.json");

  return (
    <Section title={texts.title}>
      <Switch label={texts.show} checked={pet.shown} onChange={(shown) => onPet({ ...pet, shown })} />
      <h3 className={styles.label}>{texts.mode}</h3>
      <Choice label={texts.mode} value={mode} options={modeOptions} onChange={(next) => onPet({ ...pet, mode: next })} />
      <p className={styles.hint}>{mode === "light" ? texts.lightHint : texts.live2dHint}</p>
      {mode === "live2d" && avatars !== null && live2d !== "ready" && (
        <div className={styles.notice} data-tone={canShowLive2D(live2d) ? undefined : "warning"}>
          <p>{texts.live2dStatus[live2d]}</p>
          {live2d === "no-runtime" && (
            <>
              <div className={styles.customActions}>
                <Button size="sm" icon={<FolderOpen />} onClick={onOpenRuntimeFolder}>
                  {texts.runtimeFolder}
                </Button>
                <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={onReload}>
                  {texts.reload}
                </Button>
              </div>
              <code className={styles.folder}>{avatars.runtimeFolder}</code>
            </>
          )}
        </div>
      )}

      <h3 id={avatarLabel} className={styles.label}>
        {texts.avatar}
      </h3>
      {avatars === null ? (
        <p className={styles.hint}>{texts.desktopOnly}</p>
      ) : (
        <>
          <div className={styles.avatarList} role="radiogroup" aria-labelledby={avatarLabel}>
            {mode === "light" && (
              <label className={styles.avatarItem}>
                <input type="radio" name="pet-avatar" checked={chosen === null} onChange={() => choose(null)} />
                <span className={styles.avatarIcon} aria-hidden>
                  <Avatar size={28} />
                </span>
                <span className={styles.avatarText}>
                  <span className={styles.avatarName}>{texts.ball}</span>
                  <span className={styles.avatarMeta}>{texts.ballDetail}</span>
                </span>
              </label>
            )}
            {listed.map((avatar) => {
              const manifest = avatar.manifest;
              return (
                <label key={avatar.key} className={styles.avatarItem} data-problem={avatar.problem ? true : undefined}>
                  <input
                    type="radio"
                    name="pet-avatar"
                    checked={chosen === avatar.key && manifest !== null}
                    disabled={manifest === null}
                    onChange={() => choose(avatar.key)}
                  />
                  <span className={styles.avatarIcon} aria-hidden>
                    {manifest?.icon && <img src={avatarFileUrl(avatar.key, manifest.icon)} alt="" />}
                  </span>
                  <span className={styles.avatarText}>
                    <span className={styles.avatarName}>
                      {manifest ? localizedText(manifest.name, locale) : avatar.key}
                      {manifest?.code && <span className={styles.tag}>{texts.renditions.code}</span>}
                      {manifest?.light && <span className={styles.tag}>{texts.renditions.light}</span>}
                      {manifest?.live2d && <span className={styles.tag}>{texts.renditions.live2d}</span>}
                      {avatar.development && <span className={styles.tag}>{texts.development}</span>}
                    </span>
                    {avatar.problem ? (
                      <span className={styles.problem} title={avatar.problem.kind === "manifest" ? avatar.problem.issue.message : undefined}>
                        {problemText(avatar.problem)}
                      </span>
                    ) : (
                      <span className={styles.avatarMeta}>
                        {manifest?.author ? texts.byline(manifest.author, manifest.license ?? "") : texts.noAuthor}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
          {listed.length === 0 && <p className={styles.hint}>{mode === "light" ? texts.empty : texts.emptyLive2D}</p>}
          <div className={styles.customActions}>
            <Button size="sm" icon={<FolderOpen />} onClick={onOpenFolder}>
              {texts.folder}
            </Button>
            <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={onReload}>
              {texts.reload}
            </Button>
          </div>
          <code className={styles.folder}>{avatars.folder}</code>

          <h3 className={styles.label}>{texts.agent}</h3>
          <p className={styles.hint}>{texts.agentHint}</p>
          <code className={styles.command}>{SKILL_COMMAND}</code>
        </>
      )}
      {children}
    </Section>
  );
}
