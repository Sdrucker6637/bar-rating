"use client";

import { useTour } from "@/lib/tour-context";
import { ACTIVITIES, CUSTOM_ACTIVITY_MAX_LENGTH } from "@/lib/activities";
import {
  chipCls,
  chipActiveCls,
  findBtnCls,
  inputCls,
  kickerCls,
  segmentWrapCls,
  segmentBtnCls,
  segmentBtnActiveCls,
} from "@/lib/ui";
import Icon from "./Icon";

/** Activities Mode's controls — a drawer inside the Discover search panel,
 *  shown while the Activities house-rule chip is on. Random Activity is the
 *  default; "Pick one" reveals the preset chips and a custom input. */
export default function ActivitiesPanel() {
  const {
    activityPickMode,
    setActivityPickMode,
    selectedActivityId,
    setSelectedActivityId,
    customActivity,
    setCustomActivity,
    runActivitySearch,
    searching,
  } = useTour();

  const isRandom = activityPickMode === "random";
  const selected = ACTIVITIES.find((a) => a.id === selectedActivityId) || null;
  const custom = customActivity.trim();
  const canRun = isRandom || !!selected || !!custom;
  const ctaLabel = isRandom
    ? "Roll the Activities"
    : selected
      ? `Find ${selected.label}`
      : custom
        ? `Find “${custom}”`
        : "Pick an activity";

  return (
    <div className="border-t border-line px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className={`${kickerCls} flex items-center gap-2`}>
            <Icon name="mic" size={14} className="text-gold" /> Activities
          </div>
          <p className="mb-0 mt-1 font-serif text-[0.9rem] italic text-dim">
            Something to do, not just somewhere to drink.
          </p>
        </div>
        <div
          className={`${segmentWrapCls} w-full sm:w-auto`}
          role="radiogroup"
          aria-label="Activity discovery"
        >
          <button
            type="button"
            role="radio"
            aria-checked={isRandom}
            className={`${segmentBtnCls} ${isRandom ? segmentBtnActiveCls : ""}`}
            onClick={() => setActivityPickMode("random")}
          >
            <Icon name="dice" size={13} /> Random activity
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!isRandom}
            className={`${segmentBtnCls} ${!isRandom ? segmentBtnActiveCls : ""}`}
            onClick={() => setActivityPickMode("specific")}
          >
            Pick one
          </button>
        </div>
      </div>

      {isRandom ? (
        <p className="mb-0 mt-3.5 text-[0.9rem] leading-[1.5] text-mist">
          A different activity on every card — trivia here, karaoke there,
          maybe darts or paint &amp; sip. Every roll is a new mix.
        </p>
      ) : (
        <>
          <div
            role="group"
            aria-label="Activities"
            className="mt-3.5 flex flex-wrap gap-2"
          >
            {ACTIVITIES.map((a) => {
              const on = a.id === selectedActivityId;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  className={`${chipCls} ${on ? chipActiveCls : ""}`}
                  onClick={() => {
                    setSelectedActivityId(on ? null : a.id);
                    setCustomActivity("");
                  }}
                >
                  {on ? (
                    <Icon name="check" size={13} className="text-gold" />
                  ) : (
                    a.id === "karaoke" && <Icon name="mic" size={13} />
                  )}
                  {a.label}
                </button>
              );
            })}
          </div>
          <div className="relative mt-3">
            <label htmlFor="tda-activity-custom" className="sr-only">
              Custom activity
            </label>
            <Icon
              name="search"
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute"
            />
            <input
              id="tda-activity-custom"
              className={`${inputCls} h-11 pl-10`}
              placeholder="Something else? e.g. shuffleboard, bowling"
              maxLength={CUSTOM_ACTIVITY_MAX_LENGTH}
              value={customActivity}
              onChange={(e) => {
                setCustomActivity(e.target.value);
                if (e.target.value.trim()) setSelectedActivityId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && custom && !searching) runActivitySearch();
              }}
            />
          </div>
        </>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <button
          type="button"
          className={`${findBtnCls} w-full sm:w-auto`}
          onClick={runActivitySearch}
          disabled={searching || !canRun}
        >
          <Icon name={isRandom ? "dice" : "search"} size={15} />
          {searching ? "Scouting…" : ctaLabel}
        </button>
        <span className="text-[0.8rem] text-dim">
          Each card says why it made the cut.
        </span>
      </div>
    </div>
  );
}
