import { useEffect, useMemo, useState } from 'react';
import { CreatorSetupModal } from './components/CreatorSetupModal';
import { Header } from './components/Header';
import { Stage1Morse } from './components/Stage1Morse';
import { Stage2Stego } from './components/Stage2Stego';
import { Stage3Game2D } from './components/Stage3Game2D';
import { Stage4Game3D } from './components/Stage4Game3D';
import { Stage5Dtmf } from './components/Stage5Dtmf';
import { Stage6BinaryMatrix } from './components/Stage6BinaryMatrix';
import { Stage7ShiftFlight } from './components/Stage7ShiftFlight';
import { Stage8Outside } from './components/Stage8Outside';
import { StageNavigator } from './components/StageNavigator';
import { VictoryScreen } from './components/VictoryScreen';
import type { GameConfig, GameProgress, StageNumber, ViewState } from './types';
import { decryptVictoryPayload, getActiveConfig } from './utils/crypto';

const PROGRESS_STORAGE_KEY = 'game_outside_game_progress_v3';

function loadInitialProgress(): GameProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameProgress;
      if (parsed && typeof parsed.unlockedStage === 'number') {
        return {
          unlockedStage: Math.min(9, Math.max(1, parsed.unlockedStage)) as ViewState,
          answers: parsed.answers ?? {},
        };
      }
    }
  } catch {
    // Ignore corrupted storage
  }
  return { unlockedStage: 1, answers: {} };
}

export default function App() {
  const [config, setConfig] = useState<GameConfig>(() => getActiveConfig());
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

  const victoryPayload = useMemo(() => {
    if (progress.unlockedStage < 9) return null;
    const ansTuple: [string, string, string, string, string, string, string, string] = [
      progress.answers[1] ?? '',
      progress.answers[2] ?? '',
      progress.answers[3] ?? '',
      progress.answers[4] ?? '',
      progress.answers[5] ?? '',
      progress.answers[6] ?? '',
      progress.answers[7] ?? '',
      progress.answers[8] ?? '',
    ];
    return decryptVictoryPayload(config.encryptedVictory, ansTuple);
  }, [config.encryptedVictory, progress]);

  const handleStageSolved = (stage: StageNumber, answer: string) => {
    const nextStage = Math.min(9, stage + 1) as ViewState;
    setProgress((prev) => ({
      unlockedStage: prev.unlockedStage > nextStage ? prev.unlockedStage : nextStage,
      answers: { ...prev.answers, [stage]: answer },
    }));
    setCurrentView(nextStage);
  };

  const handleResetProgress = () => {
    const fresh: GameProgress = { unlockedStage: 1, answers: {} };
    setProgress(fresh);
    setCurrentView(1);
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
    handleResetProgress();
    handleExitSetup();
  };

  const prior2D: [string, string] = [
    progress.answers[1] ?? '',
    progress.answers[2] ?? '',
  ];
  const prior3D: [string, string, string] = [
    progress.answers[1] ?? '',
    progress.answers[2] ?? '',
    progress.answers[3] ?? '',
  ];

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

      <main className="mx-auto w-full min-w-0 max-w-4xl flex-1 px-3 py-4 sm:px-6 sm:py-8">
        {!isSetupMode && (
          <StageNavigator
            currentView={currentView}
            unlockedStage={progress.unlockedStage}
            onSelectStage={(stage) => {
              if (progress.unlockedStage >= stage) {
                setCurrentView(stage);
              }
            }}
          />
        )}

        {isSetupMode ? (
          <CreatorSetupModal onApplyConfigLive={handleApplyConfigLive} />
        ) : currentView === 1 ? (
          <Stage1Morse
            stage1Hash={config.stage1Hash}
            morseUnits={config.stage1MorseUnits}
            isSolved={progress.unlockedStage > 1}
            savedAnswer={progress.answers[1]}
            onSolved={(ans) => handleStageSolved(1, ans)}
            onGoNext={() => setCurrentView(2)}
          />
        ) : currentView === 2 ? (
          <Stage2Stego
            stage2Hash={config.stage2Hash}
            imageBase64={config.stage2ImageBase64}
            isSolved={progress.unlockedStage > 2}
            savedAnswer={progress.answers[2]}
            onSolved={(ans) => handleStageSolved(2, ans)}
            onGoNext={() => setCurrentView(3)}
          />
        ) : currentView === 3 ? (
          <Stage3Game2D
            stage3Hash={config.stage3Hash}
            rewardCipher={config.stage3RewardCipher}
            priorAnswers={prior2D}
            isSolved={progress.unlockedStage > 3}
            savedAnswer={progress.answers[3]}
            onSolved={(ans) => handleStageSolved(3, ans)}
            onGoNext={() => setCurrentView(4)}
          />
        ) : currentView === 4 ? (
          <Stage4Game3D
            stage4Hash={config.stage4Hash}
            rewardCipher={config.stage4RewardCipher}
            priorAnswers={prior3D}
            isSolved={progress.unlockedStage > 4}
            savedAnswer={progress.answers[4]}
            onSolved={(ans) => handleStageSolved(4, ans)}
            onGoNext={() => setCurrentView(5)}
          />
        ) : currentView === 5 ? (
          <Stage5Dtmf
            stage5Hash={config.stage5Hash}
            dtmfTones={config.stage5DtmfTones}
            isSolved={progress.unlockedStage > 5}
            savedAnswer={progress.answers[5]}
            onSolved={(ans) => handleStageSolved(5, ans)}
            onGoNext={() => setCurrentView(6)}
          />
        ) : currentView === 6 ? (
          <Stage6BinaryMatrix
            stage6Hash={config.stage6Hash}
            binaryRows={config.stage6BinaryRows}
            isSolved={progress.unlockedStage > 6}
            savedAnswer={progress.answers[6]}
            onSolved={(ans) => handleStageSolved(6, ans)}
            onGoNext={() => setCurrentView(7)}
          />
        ) : currentView === 7 ? (
          <Stage7ShiftFlight
            stage7Hash={config.stage7Hash}
            cipherText={config.stage7Cipher}
            isSolved={progress.unlockedStage > 7}
            savedAnswer={progress.answers[7]}
            onSolved={(ans) => handleStageSolved(7, ans)}
            onGoNext={() => setCurrentView(8)}
          />
        ) : currentView === 8 ? (
          <Stage8Outside
            stage8Hash={config.stage8Hash}
            isSolved={progress.unlockedStage === 9}
            savedAnswer={progress.answers[8]}
            onSolved={(ans) => handleStageSolved(8, ans)}
            onGoVictory={() => setCurrentView(9)}
          />
        ) : (
          <VictoryScreen
            payload={victoryPayload}
            onReset={handleResetProgress}
          />
        )}
      </main>

      <footer className="border-t border-zinc-800/70 py-5 text-center text-xs text-zinc-500">
        <div className="mx-auto max-w-4xl px-4">
          Game Outside Game · ปริศนา 8 ด่าน 2D &amp; 3D เข้ารหัสด้วย SHA-256 และ AES-256
        </div>
      </footer>
    </div>
  );
}
