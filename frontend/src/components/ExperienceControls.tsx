import type { JSX } from 'react';

export interface CognitiveLoadPolicy {
  maxTimelineItems: number;
  maxEvidenceCards: number;
  animationIntensity: 'HIGH' | 'MEDIUM' | 'LOW';
  compactMode: boolean;
}

interface ExperienceControlsProps {
  soundEnabled: boolean;
  emergencyMute: boolean;
  headphoneMode: boolean;
  nightShift: boolean;
  reduceMotion: boolean;
  policy: CognitiveLoadPolicy;
  onToggleSound: () => void;
  onToggleEmergencyMute: () => void;
  onToggleHeadphoneMode: () => void;
  onToggleNightShift: () => void;
  onToggleReduceMotion: () => void;
  onPolicyChange: (next: CognitiveLoadPolicy) => void;
}

export function ExperienceControls({
  soundEnabled,
  emergencyMute,
  headphoneMode,
  nightShift,
  reduceMotion,
  policy,
  onToggleSound,
  onToggleEmergencyMute,
  onToggleHeadphoneMode,
  onToggleNightShift,
  onToggleReduceMotion,
  onPolicyChange
}: ExperienceControlsProps): JSX.Element {
  return (
    <section className="panel experience-panel">
      <h2 className="panel-title">Experience Controls</h2>

      <div className="toggle-row">
        <span>Sound</span>
        <button type="button" className="toggle-btn" onClick={onToggleSound}>
          {soundEnabled ? 'On' : 'Off'}
        </button>
      </div>

      <div className="toggle-row danger-row">
        <span>Emergency mute</span>
        <button type="button" className="toggle-btn" onClick={onToggleEmergencyMute}>
          {emergencyMute ? 'Active' : 'Ready'}
        </button>
      </div>

      <div className="toggle-row">
        <span>Headphone mode</span>
        <button type="button" className="toggle-btn" onClick={onToggleHeadphoneMode}>
          {headphoneMode ? 'Enabled' : 'Disabled'}
        </button>
      </div>

      <div className="toggle-row">
        <span>Night shift</span>
        <button type="button" className="toggle-btn" onClick={onToggleNightShift}>
          {nightShift ? 'Enabled' : 'Disabled'}
        </button>
      </div>

      <div className="toggle-row">
        <span>Reduce motion</span>
        <button type="button" className="toggle-btn" onClick={onToggleReduceMotion}>
          {reduceMotion ? 'Enabled' : 'Disabled'}
        </button>
      </div>

      <div className="policy-grid">
        <label>
          <span>Timeline limit</span>
          <input
            type="number"
            min={5}
            max={120}
            step={5}
            value={policy.maxTimelineItems}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              if (Number.isFinite(parsed)) {
                onPolicyChange({ ...policy, maxTimelineItems: Math.max(5, Math.min(120, parsed)) });
              }
            }}
          />
        </label>

        <label>
          <span>Evidence card limit</span>
          <input
            type="number"
            min={2}
            max={12}
            value={policy.maxEvidenceCards}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              if (Number.isFinite(parsed)) {
                onPolicyChange({ ...policy, maxEvidenceCards: Math.max(2, Math.min(12, parsed)) });
              }
            }}
          />
        </label>

        <label>
          <span>Animation intensity</span>
          <select
            value={policy.animationIntensity}
            onChange={(event) => {
              onPolicyChange({
                ...policy,
                animationIntensity: event.target.value as CognitiveLoadPolicy['animationIntensity']
              });
            }}
          >
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
        </label>

        <div className="toggle-row compact-row">
          <span>Compact mode</span>
          <button
            type="button"
            className="toggle-btn"
            onClick={() => onPolicyChange({ ...policy, compactMode: !policy.compactMode })}
          >
            {policy.compactMode ? 'Enabled' : 'Disabled'}
          </button>
        </div>
      </div>
    </section>
  );
}
