import { useState } from "react";
import type { Settings } from "../../ipc/types";
import { TypographyControls } from "./TypographyControls";
import { ThemeControls } from "./ThemeControls";

interface Props {
  settings: Settings;
  onChange: (field: keyof Settings, value: string) => void;
  onClose: () => void;
}

export function ReaderSettingsPanel({ settings, onChange, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<"general" | "appearance">(
    "appearance",
  );

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reader-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="settings-header">
          <h2 id="reader-settings-title">Settings</h2>
          <button
            type="button"
            className="close-button"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="settings-tabs" role="tablist" aria-label="Settings">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "general"}
            className={`tab-button ${activeTab === "general" ? "active" : ""}`}
            onClick={() => setActiveTab("general")}
          >
            General
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "appearance"}
            className={`tab-button ${
              activeTab === "appearance" ? "active" : ""
            }`}
            onClick={() => setActiveTab("appearance")}
          >
            Appearance
          </button>
        </div>

        <div className="settings-content">
          {activeTab === "general" ? (
            <div className="settings-tab-content">
              <h3>General Settings</h3>
              <div className="setting-group">
                <label>Reading profile</label>
                <p className="setting-description">
                  Stage 1 keeps the reader focused on local EPUB reading,
                  notes, highlights, and reading position.
                </p>
                <div className="setting-value">Current book settings</div>
              </div>
            </div>
          ) : (
            <div className="settings-tab-content">
              <h3>Appearance</h3>
              <ThemeControls
                theme={settings.theme}
                onChange={(t) => onChange("theme", t)}
              />
              <TypographyControls settings={settings} onChange={onChange} />
            </div>
          )}
        </div>

        <div className="settings-footer">
          <div className="keyboard-hint">
            <span>Press Settings to reopen this panel</span>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn-primary" onClick={onClose}>
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
