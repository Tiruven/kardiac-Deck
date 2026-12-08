import { useTranslation } from 'react-i18next';
import {
  EMOTE_IDS,
  QUICK_PHRASES,
  type EmoteId,
  type QuickPhraseId,
  type ServerEmoteMessage,
} from '@card-game/shared';

const EMOTE_GLYPHS: Record<EmoteId, string> = {
  clap: '👏',
  fire: '🔥',
  thinking: '🤔',
  laugh: '😄',
  trophy: '🏆',
  wave: '👋',
};

export interface EmoteBarProps {
  readonly onSendEmote: (emoteId: EmoteId) => void;
  readonly onSendPhrase: (phraseId: QuickPhraseId) => void;
  readonly recentEmotes: readonly ServerEmoteMessage[];
  readonly mutedUserIds: ReadonlySet<string>;
}

export function EmoteBar({
  onSendEmote,
  onSendPhrase,
  recentEmotes,
  mutedUserIds,
}: EmoteBarProps) {
  const { t } = useTranslation();
  const visible = recentEmotes.filter((e) => !mutedUserIds.has(e.userId)).slice(-4);

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold">{t('multiplayer.emotes.title')}</span>
        <div className="flex flex-wrap gap-1">
          {EMOTE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-label={id}
              onClick={() => onSendEmote(id)}
              className="min-h-[32px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-base hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
            >
              {EMOTE_GLYPHS[id]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PHRASES.map((phraseId) => (
          <button
            key={phraseId}
            type="button"
            onClick={() => onSendPhrase(phraseId)}
            className="min-h-[30px] rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {t(`multiplayer.emotes.phrases.${phraseId}`)}
          </button>
        ))}
      </div>

      {visible.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {visible.map((item) => (
            <span
              key={item.id}
              className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-900 dark:bg-sky-950 dark:text-sky-200"
            >
              {item.name}:{' '}
              {item.emoteId ? EMOTE_GLYPHS[item.emoteId] : null}{' '}
              {item.phraseId ? t(`multiplayer.emotes.phrases.${item.phraseId}`) : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
