import { useEffect, useMemo, useState } from 'react';
import { CreatorSetupModal } from './components/CreatorSetupModal';
import { Header } from './components/Header';
import { SaveLoadBar } from './components/SaveLoadBar';
import { Stage1Bastion2D } from './components/Stage1Bastion2D';
import { Stage2Stalker3D } from './components/Stage2Stalker3D';
import { Stage3TwinSurge2D } from './components/Stage3TwinSurge2D';
import { Stage4Skyway3D } from './components/Stage4Skyway3D';
import { Stage5Prism2D } from './components/Stage5Prism2D';
import { Stage6Spire3D } from './components/Stage6Spire3D';
import { Stage7Crossfire2D } from './components/Stage7Crossfire2D';
import { Stage8Wire2D } from './components/Stage8Wire2D';
import { Stage9Crucible3D } from './components/Stage9Crucible3D';
import { Stage10Apex3D } from './components/Stage10Apex3D';
import { StageNavigator } from './components/StageNavigator';
import { VictoryScreen } from './components/VictoryScreen';
import {
  TOTAL_STAGES,
  VICTORY_VIEW,
  type AssistTier,
  type GameConfig,
  type GameProgress,
  type StageNumber,
  type StageTuple,
  type ViewState,
} from './types';
import { stopBgm } from './utils/bgm';
import {
  buildSaveFileJson,
  decryptVictoryPayload,
  getActiveConfig,
  parseSaveFileJson,
} from './utils/crypto';

const PROGRESS_STORAGE_KEY = 'game_outside_game_progress_v6';

function loadInitialProgress(): GameProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameProgress;
      if (parsed && typeof parsed.unlockedStage === 'number') {
        return {
          unlockedStage: Math.min(VICTORY_VIEW, Math.max(1, parsed.unlockedStage)) as ViewState,
          answers: parsed.answers ?? {},
          assistsUsed: parsed.assistsUsed ?? {},
        };
      }
    }
  } catch {
    // Ignore corrupted storage
  }
  return { unlockedStage: 1, answers: {}, assistsUsed: {} };
}

export default function App() {
  const [config, setConfig] = useState<GameConfig>(() => getActiveConfig());
  const [customConfigApplied, setCustomConfigApplied] = useState<boolean>(false);
  const [isSetupMode, setIsSetupMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('setup') === 'true';
  });
  const [progress, setProgress] = useState<GameProgress>(loadInitialProgress);
  const [currentView, setCurrentView] = useState<ViewState>(
    () => loadInitialProgress().unlockedStage,
  );

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [progress]);

  useEffect(() => {
    stopBgm();
    return () => stopBgm();
  }, [currentView, isSetupMode]);

  const victoryPayload = useMemo(() => {
    if (progress.unlockedStage < VICTORY_VIEW) return null;
    const ansTuple: StageTuple = [
      progress.answers[1] ?? '',
      progress.answers[2] ?? '',
      progress.answers[3] ?? '',
      progress.answers[4] ?? '',
      progress.answers[5] ?? '',
      progress.answers[6] ?? '',
      progress.answers[7] ?? '',
      progress.answers[8] ?? '',
      progress.answers[9] ?? '',
      progress.answers[10] ?? '',
    ];
    return decryptVictoryPayload(config.encryptedVictory, ansTuple);
  }, [config.encryptedVictory, progress]);

  const handleStageSolved = (stage: StageNumber, answer: string) => {
    const nextStage = Math.min(VICTORY_VIEW, stage + 1) as ViewState;
    setProgress((prev) => ({
      unlockedStage: prev.unlockedStage > nextStage ? prev.unlockedStage : nextStage,
      answers: { ...prev.answers, [stage]: answer },
      assistsUsed: prev.assistsUsed ?? {},
    }));
    setCurrentView(nextStage);
  };

  const handleRecordAssist = (stage: StageNumber, tier: AssistTier) => {
    if (tier <= 0) return;
    setProgress((prev) => {
      const current = prev.assistsUsed?.[stage] ?? 0;
      if (tier <= current) return prev;
      return {
        ...prev,
        assistsUsed: { ...(prev.assistsUsed ?? {}), [stage]: tier },
      };
    });
  };

  const handleResetProgress = () => {
    const fresh: GameProgress = { unlockedStage: 1, answers: {}, assistsUsed: {} };
    setProgress(fresh);
    setCurrentView(1);
  };

  const handleExportSave = () => {
    const json = buildSaveFileJson(progress);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `take-your-gift-save-stage${progress.unlockedStage}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportSaveFile = (
    jsonText: string,
  ): { ok: true; message: string } | { ok: false; error: string } => {
    const result = parseSaveFileJson(jsonText, config);
    if (!result.ok) {
      return result;
    }
    setProgress(result.progress);
    setCurrentView(result.progress.unlockedStage);
    const solved =
      result.progress.unlockedStage === VICTORY_VIEW
        ? TOTAL_STAGES
        : Math.max(0, result.progress.unlockedStage - 1);
    return {
      ok: true,
      message: `โหลดไฟล์เซฟสำเร็จ (ปลดล็อกถึงด่าน ${result.progress.unlockedStage === VICTORY_VIEW ? 'ของขวัญ' : result.progress.unlockedStage}, ผ่านแล้ว ${solved}/${TOTAL_STAGES})`,
    };
  };

  const handleExitSetup = () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('setup');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
    setIsSetupMode(false);
  };

  const handleApplyConfigLive = (newConfig: GameConfig) => {
    setConfig(newConfig);
    setCustomConfigApplied(true);
    handleResetProgress();
    handleExitSetup();
  };

  const getPriorAnswers = (stage: StageNumber): string[] => {
    const arr: string[] = [];
    for (let i = 1; i < stage; i++) {
      arr.push(progress.answers[i as StageNumber] ?? '');
    }
    return arr;
  };

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <Header
        currentView={currentView}
        unlockedStage={progress.unlockedStage}
        isSetupMode={isSetupMode}
        onSelectStage={(stage) => {
          if (progress.unlockedStage >= stage) {
            setCurrentView(stage);
          }
        }}
        onResetProgress={handleResetProgress}
        onExitSetup={handleExitSetup}
      />

      <main className="mx-auto w-full min-w-0 max-w-4xl flex-1 px-2 py-2 sm:px-6 sm:py-8">
        {!isSetupMode && (
          <>
            <StageNavigator
              currentView={currentView}
              unlockedStage={progress.unlockedStage}
              onSelectStage={(stage) => {
                if (progress.unlockedStage >= stage) {
                  setCurrentView(stage);
                }
              }}
            />
            <SaveLoadBar
              unlockedStage={progress.unlockedStage}
              onExportSave={handleExportSave}
              onImportSaveFile={handleImportSaveFile}
            />
          </>
        )}

        {isSetupMode ? (
          <CreatorSetupModal onApplyConfigLive={handleApplyConfigLive} />
        ) : currentView === 1 ? (
          <Stage1Bastion2D
            stageNumber={1}
            stageHash={config.stageHashes[0]}
            rewardCipher={config.stageRewardCiphers[0]}
            priorAnswers={getPriorAnswers(1)}
            isSolved={progress.unlockedStage > 1}
            savedAnswer={progress.answers[1]}
            onAssistUsed={(t) => handleRecordAssist(1, t)}
            onSolved={(ans) => handleStageSolved(1, ans)}
            onGoNext={() => setCurrentView(2)}
          />
        ) : currentView === 2 ? (
          <Stage4Skyway3D
            stageNumber={2}
            stageHash={config.stageHashes[1]}
            rewardCipher={config.stageRewardCiphers[1]}
            priorAnswers={getPriorAnswers(2)}
            isSolved={progress.unlockedStage > 2}
            savedAnswer={progress.answers[2]}
            onAssistUsed={(t) => handleRecordAssist(2, t)}
            onSolved={(ans) => handleStageSolved(2, ans)}
            onGoNext={() => setCurrentView(3)}
          />
        ) : currentView === 3 ? (
          <Stage3TwinSurge2D
            stageNumber={3}
            stageHash={config.stageHashes[2]}
            rewardCipher={config.stageRewardCiphers[2]}
            priorAnswers={getPriorAnswers(3)}
            isSolved={progress.unlockedStage > 3}
            savedAnswer={progress.answers[3]}
            onAssistUsed={(t) => handleRecordAssist(3, t)}
            onSolved={(ans) => handleStageSolved(3, ans)}
            onGoNext={() => setCurrentView(4)}
          />
        ) : currentView === 4 ? (
          <Stage2Stalker3D
            stageNumber={4}
            stageHash={config.stageHashes[3]}
            rewardCipher={config.stageRewardCiphers[3]}
            priorAnswers={getPriorAnswers(4)}
            isSolved={progress.unlockedStage > 4}
            savedAnswer={progress.answers[4]}
            onAssistUsed={(t) => handleRecordAssist(4, t)}
            onSolved={(ans) => handleStageSolved(4, ans)}
            onGoNext={() => setCurrentView(5)}
          />
        ) : currentView === 5 ? (
          <Stage5Prism2D
            stageNumber={5}
            stageHash={config.stageHashes[4]}
            rewardCipher={config.stageRewardCiphers[4]}
            priorAnswers={getPriorAnswers(5)}
            isSolved={progress.unlockedStage > 5}
            savedAnswer={progress.answers[5]}
            onAssistUsed={(t) => handleRecordAssist(5, t)}
            onSolved={(ans) => handleStageSolved(5, ans)}
            onGoNext={() => setCurrentView(6)}
          />
        ) : currentView === 6 ? (
          <Stage6Spire3D
            stageNumber={6}
            stageHash={config.stageHashes[5]}
            rewardCipher={config.stageRewardCiphers[5]}
            priorAnswers={getPriorAnswers(6)}
            isSolved={progress.unlockedStage > 6}
            savedAnswer={progress.answers[6]}
            onAssistUsed={(t) => handleRecordAssist(6, t)}
            onSolved={(ans) => handleStageSolved(6, ans)}
            onGoNext={() => setCurrentView(7)}
          />
        ) : currentView === 7 ? (
          <Stage7Crossfire2D
            stageNumber={7}
            stageHash={config.stageHashes[6]}
            rewardCipher={config.stageRewardCiphers[6]}
            priorAnswers={getPriorAnswers(7)}
            isSolved={progress.unlockedStage > 7}
            savedAnswer={progress.answers[7]}
            onAssistUsed={(t) => handleRecordAssist(7, t)}
            onSolved={(ans) => handleStageSolved(7, ans)}
            onGoNext={() => setCurrentView(8)}
          />
        ) : currentView === 8 ? (
          <Stage8Wire2D
            stageNumber={8}
            stageHash={config.stageHashes[7]}
            rewardCipher={config.stageRewardCiphers[7]}
            priorAnswers={getPriorAnswers(8)}
            isSolved={progress.unlockedStage > 8}
            savedAnswer={progress.answers[8]}
            onAssistUsed={(t) => handleRecordAssist(8, t)}
            onSolved={(ans) => handleStageSolved(8, ans)}
            onGoNext={() => setCurrentView(9)}
          />
        ) : currentView === 9 ? (
          <Stage9Crucible3D
            stageNumber={9}
            stageHash={config.stageHashes[8]}
            rewardCipher={config.stageRewardCiphers[8]}
            priorAnswers={getPriorAnswers(9)}
            isSolved={progress.unlockedStage > 9}
            savedAnswer={progress.answers[9]}
            onAssistUsed={(t) => handleRecordAssist(9, t)}
            onSolved={(ans) => handleStageSolved(9, ans)}
            onGoNext={() => setCurrentView(10)}
          />
        ) : currentView === 10 ? (
          <Stage10Apex3D
            stageNumber={10}
            stageHash={config.stageHashes[9]}
            rewardCipher={config.stageRewardCiphers[9]}
            priorAnswers={getPriorAnswers(10)}
            isSolved={progress.unlockedStage === VICTORY_VIEW}
            savedAnswer={progress.answers[10]}
            onAssistUsed={(t) => handleRecordAssist(10, t)}
            onSolved={(ans) => handleStageSolved(10, ans)}
            onGoNext={() => setCurrentView(VICTORY_VIEW)}
          />
        ) : (
          <VictoryScreen
            payload={victoryPayload}
            assistsUsed={progress.assistsUsed}
            overrideSteamKey={customConfigApplied ? undefined : 'YXTW2-45849-Q4DMP'}
            onReset={handleResetProgress}
          />
        )}
      </main>

      <footer className="border-t border-zinc-800/70 py-4 text-center text-xs text-zinc-500">
        <div className="mx-auto max-w-4xl px-4">
          Take Your Gift · มินิเกม 10 ด่าน 2D &amp; 3D พร้อมระบบบันทึกเซฟไฟล์
        </div>
      </footer>
    </div>
  );
}
