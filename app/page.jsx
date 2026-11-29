'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Navigation, { SidebarRail } from './components/Navigation';
import TranspilerStudio from './components/TranspilerStudio';
import CommandPalette from './components/CommandPalette';
import ApiPlayground from './components/ApiPlayground';
import WebhookInspector from './components/WebhookInspector';
import CodeComparisonView from './components/CodeComparisonView';
import AuthModal from './components/AuthModal';
import {
  LandingHeroView,
  DashboardWorkspaceView,
  VerificationStudioView,
  AssistantWorkspaceView,
  LearningWorkspaceView,
} from './components/ShowcaseViews';
import {
  FilesWorkspaceView,
  HistoryWorkspaceView,
  AnalysisWorkspaceView,
  TestsWorkspaceView,
  SettingsWorkspaceView,
} from './components/WorkspaceViews';
import {
  studioTranspileAction,
  studioDispatchWebhookAction,
  studioGetSampleSignatureAction,
} from './actions.js';
import { evaluatePythonStdout } from '../lib/stdout-eval';
import { generateJUnitTestSuite } from '../lib/junit-generator';

const DEFAULT_SETTINGS = {
  theme: 'dark',
  accent: 'orange',
  defaultJavaVersion: 'Java 21 LTS',
  defaultMode: 'strict',
  fontSize: 13,
  wordWrap: false,
  showLineNumbers: true,
  autoSaveDraft: true,
  reducedMotion: false,
};

const INITIAL_SAMPLE_WEBHOOK = {
  id: 'wh_ciap_init99',
  statusCode: 200,
  eventType: 'code.conversion.completed',
  timestamp: '2026-11-15T10:30:00.000Z',
  targetUrl: '/api/v1/webhook-demo',
  headers: {
    'Content-Type': 'application/json',
    'User-Agent': 'JForge-Webhook-Dispatcher/1.0',
    'X-Event-Type': 'code.conversion.completed',
    'X-JForge-Delivery': 'wh_ciap_init99',
    'X-Signature-SHA256': '',
    'X-JForge-Signature': '',
  },
  payload: {
    id: 'wh_ciap_init99',
    event: 'code.conversion.completed',
    status: 'delivered',
    created_at: '2026-11-15T10:30:00.000Z',
    data: {
      source_language: 'python',
      target_language: 'java',
      execution_time_ms: 0,
      python_lines: 0,
      java_preview: '// Ready',
    },
  },
};

function mergeSelectionIntoJavaClass(existingJava, fragment) {
  const existing = typeof existingJava === 'string' ? existingJava.trim() : '';
  const rawFrag = typeof fragment === 'string' ? fragment.trim() : '';
  if (!existing || !/\bclass\s+\w+/.test(existing)) {
    return rawFrag;
  }

  let inner = rawFrag.replace(/^\s*package\s+[a-zA-Z0-9_.]+\s*;\s*\n?/gm, '').replace(/^\s*import\s+[^\n;]+;\s*\n?/gm, '').trim();
  const classMatch = inner.match(/\bpublic\s+class\s+\w+\s*\{([\s\S]*)\}\s*$/);
  if (classMatch) {
    inner = classMatch[1].trim();
  }
  const lastBrace = existing.lastIndexOf('}');
  if (lastBrace < 0) return `${existing}\n\n${inner}`;
  const indented = inner
    .split('\n')
    .map((l) => (l.trim() ? `    ${l}` : ''))
    .join('\n');
  return `${existing.slice(0, lastBrace).trimEnd()}\n\n    // Merged converted selection\n${indented}\n${existing.slice(lastBrace)}`;
}

function computeProgramStdout(pyCode) {
  if (!pyCode || !pyCode.trim()) return '';
  const outputs = evaluatePythonStdout(pyCode);
  return outputs.length > 0 ? outputs.join('\n') : '';
}

export default function JForgeOrchestrator() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  // Start on Landing Hero showcase ('landing') when empty; restores into 'studio' automatically if user had a saved draft
  const [activeView, setActiveView] = useState('landing');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Clean Empty Studio State (Zero presets auto-loaded)
  const [workspaceFiles, setWorkspaceFiles] = useState([
    {
      id: 'tab_1',
      title: 'Untitled conversion',
      filename: 'main.py',
      pythonCode: '',
      javaCode: '',
      javaTargetVersion: 'Java 21 LTS',
    },
  ]);
  const [activeFileId, setActiveFileId] = useState('tab_1');
  const [conversionTitle, setConversionTitle] = useState('Untitled conversion');
  const [pythonCode, setPythonCode] = useState('');
  const [javaCode, setJavaCode] = useState('');
  const [selectedPython, setSelectedPython] = useState('');
  const [javaTargetVersion, setJavaTargetVersion] = useState('Java 21 LTS');
  const [conversionMode, setConversionMode] = useState('strict');
  const [conversionConfig, setConversionConfig] = useState({
    packageName: 'com.jforge.ciap',
    className: 'Solution',
    includeComments: true,
    includeJavadoc: false,
    includeMain: true,
  });
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  const [executionStdout, setExecutionStdout] = useState('');
  const [isTranspiling, setIsTranspiling] = useState(false);
  const [bypassCache, setBypassCache] = useState(false);
  const [selfHealing, setSelfHealing] = useState(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState('Auto-saved locally');

  // Auth, History & Verification State
  const [authUser, setAuthUser] = useState(null);
  const [guestRemaining, setGuestRemaining] = useState(3);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState('');
  const [history, setHistory] = useState([]);
  const [verificationReport, setVerificationReport] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isRepairing, setIsRepairing] = useState(false);
  const [programStdin, setProgramStdin] = useState('');
  const [multiTestCases, setMultiTestCases] = useState([]);
  const [previousJavaCode, setPreviousJavaCode] = useState(null);
  const [redoJavaCode, setRedoJavaCode] = useState(null);
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const [generatedUnitTest, setGeneratedUnitTest] = useState('');
  const [isGeneratingTests, setIsGeneratingTests] = useState(false);

  // API Playground & Webhook State
  const [pgApiKey, setPgApiKey] = useState('');
  const [pgRequestBody, setPgRequestBody] = useState(
    JSON.stringify(
      {
        source_language: 'python',
        target_language: 'java',
        java_version: '21',
        python_code: 'def square(x: int) -> int:\n    return x * x\n\nprint(square(9))',
        webhook_url: '/api/v1/webhook-demo',
      },
      null,
      2
    )
  );
  const [pgStatusBadge, setPgStatusBadge] = useState({ code: 200, text: 'Ready', color: 'emerald' });
  const [pgResponseLatency, setPgResponseLatency] = useState(0);
  const [pgResponseHeaders, setPgResponseHeaders] = useState({});
  const [pgResponseBody, setPgResponseBody] = useState('');
  const [isPgLoading, setIsPgLoading] = useState(false);
  const [webhookEndpointUrl, setWebhookEndpointUrl] = useState('/api/v1/webhook-demo');
  const [webhookSigningSecret, setWebhookSigningSecret] = useState('');
  const [webhookEventTopic, setWebhookEventTopic] = useState('code.conversion.completed');
  const [webhookDeliveries, setWebhookDeliveries] = useState([INITIAL_SAMPLE_WEBHOOK]);
  const [selectedWebhookIndex, setSelectedWebhookIndex] = useState(0);

  // Toast State
  const [toast, setToast] = useState({ visible: false, message: '' });
  const [copiedId, setCopiedId] = useState(null);
  const toastTimerRef = useRef(null);
  const draftTimerRef = useRef(null);
  const authEpochRef = useRef(0);
  const cancelRef = useRef({ cancelled: false, abortController: null });

  const showToast = (message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ visible: true, message });
    toastTimerRef.current = setTimeout(() => {
      setToast({ visible: false, message: '' });
    }, 2400);
  };

  const promptSignIn = (reason = '') => {
    setAuthPromptReason(reason);
    setAuthModalOpen(true);
  };

  const copyToClipboard = (text, id, toastMsg) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
    } else {
      const temp = document.createElement('textarea');
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
    showToast(toastMsg || 'Copied to clipboard');
  };

  const applyJavaChangeWithUndo = (nextJava) => {
    setPreviousJavaCode(javaCode);
    setRedoJavaCode(null);
    setJavaCode(nextJava);
    if (verificationReport) setVerificationReport(null);
    if (generatedUnitTest) setGeneratedUnitTest('');
  };

  const handleUndoJava = () => {
    if (!previousJavaCode) return;
    setRedoJavaCode(javaCode);
    setJavaCode(previousJavaCode);
    setPreviousJavaCode(null);
    if (verificationReport) setVerificationReport(null);
    if (generatedUnitTest) setGeneratedUnitTest('');
    showToast('Reverted previous Java edit');
  };

  const handleRedoJava = () => {
    if (!redoJavaCode) return;
    setPreviousJavaCode(javaCode);
    setJavaCode(redoJavaCode);
    setRedoJavaCode(null);
    if (verificationReport) setVerificationReport(null);
    if (generatedUnitTest) setGeneratedUnitTest('');
    showToast('Reapplied undone Java edit');
  };

  const handleInsertJavaSelection = (fragment) => {
    const merged = mergeSelectionIntoJavaClass(javaCode, fragment);
    applyJavaChangeWithUndo(merged);
    showToast('Inserted converted selection into Java workspace');
  };

  const updateSetting = (key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem('jforge_settings', JSON.stringify(next));
        if (key === 'theme') {
          localStorage.setItem('jforge_theme', value);
          document.documentElement.setAttribute('data-theme', value);
        }
        if (key === 'accent') {
          localStorage.setItem('jforge_accent', value);
          document.documentElement.setAttribute('data-accent', value);
        }
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const resolvedUserId = authUser?.id || authUser?.sub || '';
  const storageScope = resolvedUserId ? `u_${String(resolvedUserId).replace(/[^a-zA-Z0-9_-]/g, '')}` : 'guest';
  const draftStorageKey = `jforge_draft_${storageScope}`;
  const historyStorageKey = `jforge_history_${storageScope}`;
  const scopedKeysRef = useRef({ draftKey: draftStorageKey, historyKey: historyStorageKey });
  useEffect(() => {
    scopedKeysRef.current = { draftKey: draftStorageKey, historyKey: historyStorageKey };
  }, [draftStorageKey, historyStorageKey]);

  const resetActiveWorkspaceState = () => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    setHistory([]);
    setPythonCode('');
    setJavaCode('');
    setSelectedPython('');
    setPreviousJavaCode(null);
    setRedoJavaCode(null);
    setMultiTestCases([]);
    setProgramStdin('');
    setSelfHealing(null);
    setAdditionalInstructions('');
    setWebhookDeliveries([INITIAL_SAMPLE_WEBHOOK]);
    setSelectedWebhookIndex(0);
    setPgResponseBody('');
    setPgResponseHeaders({});
    setPgResponseLatency(0);
    setPgStatusBadge({ code: 200, text: 'Ready', color: 'emerald' });
    setConversionTitle('Untitled conversion');
    setVerificationReport(null);
    setGeneratedUnitTest('');
    setExecutionStdout('');
    setWorkspaceFiles([
      {
        id: 'tab_1',
        title: 'Untitled conversion',
        filename: 'main.py',
        pythonCode: '',
        javaCode: '',
        javaTargetVersion: 'Java 21 LTS',
      },
    ]);
    setActiveFileId('tab_1');
    setSessionEpoch((e) => e + 1);
  };

  const handleClearLocalData = () => {
    try {
      localStorage.removeItem(draftStorageKey);
      localStorage.removeItem(historyStorageKey);
      localStorage.removeItem('jforge_draft_v2');
      localStorage.removeItem('jforge_history');
    } catch {
      // Ignore
    }
    if (!authUser) setHistory([]);
    setAutoSaveStatus('Local data cleared');
    showToast('Cleared local drafts & history');
  };

  // Load session, theme/accent settings, scoped draft, and user-isolated history (guarded against stale async & multi-tab switches)
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const authErr = params.get('auth_error');
    if (authErr) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const syncSessionAndWorkspace = async (restoreDraft = true) => {
      const myEpoch = ++authEpochRef.current;
      try {
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        const sess = await res.json();
        if (!active || authEpochRef.current !== myEpoch) return;

        const user = sess?.authenticated ? sess.user : null;
        const userUid = user?.id || user?.sub || '';
        setAuthUser(user);

        const activeScope = userUid ? `u_${String(userUid).replace(/[^a-zA-Z0-9_-]/g, '')}` : 'guest';
        const activeDraftKey = `jforge_draft_${activeScope}`;
        const activeHistKey = `jforge_history_${activeScope}`;

        try {
          // Always scrub deprecated unscoped localStorage keys to prevent cross-account leakage
          localStorage.removeItem('jforge_draft_v2');
          localStorage.removeItem('jforge_history');

          const savedSettingsRaw = localStorage.getItem('jforge_settings');
          const parsedSettings = savedSettingsRaw ? JSON.parse(savedSettingsRaw) : null;
          if (parsedSettings && typeof parsedSettings === 'object') {
            const cleanTheme = ['dark', 'light'].includes(parsedSettings.theme) ? parsedSettings.theme : 'dark';
            const cleanAccent = ['orange', 'violet', 'emerald', 'sky', 'rose'].includes(parsedSettings.accent)
              ? parsedSettings.accent
              : 'orange';
            setSettings({ ...DEFAULT_SETTINGS, ...parsedSettings, theme: cleanTheme, accent: cleanAccent });
            document.documentElement.setAttribute('data-theme', cleanTheme);
            document.documentElement.setAttribute('data-accent', cleanAccent);
            if (parsedSettings.defaultJavaVersion) setJavaTargetVersion(parsedSettings.defaultJavaVersion);
            if (parsedSettings.defaultMode) setConversionMode(parsedSettings.defaultMode);
          }

          if (restoreDraft && (!parsedSettings || parsedSettings.autoSaveDraft !== false)) {
            const savedDraftRaw = localStorage.getItem(activeDraftKey);
            if (savedDraftRaw) {
              const draft = JSON.parse(savedDraftRaw);
              if (draft && typeof draft === 'object' && (draft.pythonCode || draft.javaCode)) {
                setConversionTitle(draft.title || 'Untitled conversion');
                setPythonCode(draft.pythonCode || '');
                setJavaCode(draft.javaCode || '');
                if (draft.javaTargetVersion) setJavaTargetVersion(draft.javaTargetVersion);
                setAutoSaveStatus('Restored local draft');
              }
            }
          }

          if (!user) {
            const savedHist = JSON.parse(localStorage.getItem(activeHistKey) || '[]');
            setHistory(Array.isArray(savedHist) ? savedHist.slice(0, 25) : []);
          }
        } catch {
          // Ignore corrupted storage
        }

        if (authErr && restoreDraft) {
          setAuthPromptReason(`Sign-in did not complete (${authErr}).`);
          setAuthModalOpen(true);
        }

        if (user) {
          try {
            const r = await fetch('/api/history', { cache: 'no-store' });
            const h = await r.json();
            if (!active || authEpochRef.current !== myEpoch) return;
            if (h?.ok && Array.isArray(h.items)) {
              setHistory(h.items.slice(0, 25));
            } else {
              setHistory([]);
            }
          } catch {
            if (active && authEpochRef.current === myEpoch) setHistory([]);
          }
          studioGetSampleSignatureAction()
            .then((resSig) => {
              if (!active || authEpochRef.current !== myEpoch || !resSig?.ok || !resSig.headers?.['X-Signature-SHA256']) return;
              setWebhookDeliveries((prev) =>
                prev.map((item, idx) =>
                  idx === 0 && item.id === INITIAL_SAMPLE_WEBHOOK.id && !item.headers?.['X-Signature-SHA256']
                    ? { ...item, headers: { ...item.headers, ...resSig.headers } }
                    : item
                )
              );
            })
            .catch(() => {});
        }
      } catch {
        // Ignore network transient failure
      }
    };

    void syncSessionAndWorkspace(true);

    const clearScopedStorageKeys = () => {
      try {
        localStorage.removeItem(scopedKeysRef.current.draftKey);
        localStorage.removeItem(scopedKeysRef.current.historyKey);
        localStorage.removeItem('jforge_draft_guest');
        localStorage.removeItem('jforge_history_guest');
        localStorage.removeItem('jforge_draft_v2');
        localStorage.removeItem('jforge_history');
      } catch {
        // Ignore storage errors
      }
    };

    const onStorageSync = (e) => {
      if (e.key === 'jforge_auth_sync_event') {
        authEpochRef.current += 1;
        if (String(e.newValue || '').startsWith('logout_')) {
          clearScopedStorageKeys();
        }
        resetActiveWorkspaceState();
        setAuthUser(null);
        void syncSessionAndWorkspace(true);
      }
    };
    window.addEventListener('storage', onStorageSync);

    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('jforge_auth_sync');
      bc.onmessage = (evt) => {
        authEpochRef.current += 1;
        if (evt?.data?.type === 'logout') {
          clearScopedStorageKeys();
        }
        resetActiveWorkspaceState();
        setAuthUser(null);
        void syncSessionAndWorkspace(true);
      };
    }

    return () => {
      active = false;
      window.removeEventListener('storage', onStorageSync);
      bc?.close();
    };
  }, []);

  // Debounced user-scoped auto-save draft (cancelled cleanly on logout or code reset)
  useEffect(() => {
    if (!settings.autoSaveDraft) return undefined;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    const captureScopeKey = draftStorageKey;
    const captureEpoch = authEpochRef.current;

    draftTimerRef.current = setTimeout(() => {
      if (authEpochRef.current !== captureEpoch) return;
      if (!pythonCode && !javaCode) return;
      try {
        localStorage.setItem(
          captureScopeKey,
          JSON.stringify({
            title: conversionTitle,
            pythonCode,
            javaCode,
            javaTargetVersion,
            savedAt: new Date().toISOString(),
          })
        );
        const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setAutoSaveStatus(`Auto-saved ${nowStr}`);
      } catch {
        setAutoSaveStatus('Draft storage full');
      }
    }, 600);
    return () => {
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
    };
  }, [pythonCode, javaCode, conversionTitle, javaTargetVersion, settings.autoSaveDraft, draftStorageKey]);

  const handleLogout = async () => {
    authEpochRef.current += 1;
    resetActiveWorkspaceState();
    setAuthUser(null);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear client session cleanly
    }
    try {
      localStorage.removeItem(draftStorageKey);
      localStorage.removeItem(historyStorageKey);
      localStorage.removeItem('jforge_draft_guest');
      localStorage.removeItem('jforge_history_guest');
      localStorage.removeItem('jforge_draft_v2');
      localStorage.removeItem('jforge_history');
      localStorage.setItem('jforge_auth_sync_event', `logout_${Date.now()}`);
    } catch {
      // Ignore storage failures
    }
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('jforge_auth_sync');
      bc.postMessage({ type: 'logout', ts: Date.now() });
      bc.close();
    }
    showToast('Signed out and cleared active session data');
  };

  // Workspace multi-tab buffers
  const handleSelectWorkspaceFile = (fileId) => {
    setWorkspaceFiles((prev) =>
      prev.map((f) =>
        f.id === activeFileId ? { ...f, title: conversionTitle, pythonCode, javaCode, javaTargetVersion } : f
      )
    );
    const target = workspaceFiles.find((f) => f.id === fileId);
    if (target) {
      setActiveFileId(target.id);
      setConversionTitle(target.title || 'Untitled conversion');
      setPythonCode(target.pythonCode || '');
      setJavaCode(target.javaCode || '');
      if (target.javaTargetVersion) setJavaTargetVersion(target.javaTargetVersion);
      setVerificationReport(null);
    }
  };

  const handleCreateWorkspaceFile = () => {
    const newId = `tab_${Date.now()}`;
    const savedCurrent = workspaceFiles.map((f) =>
      f.id === activeFileId ? { ...f, title: conversionTitle, pythonCode, javaCode, javaTargetVersion } : f
    );
    const nextFile = {
      id: newId,
      title: `Untitled ${savedCurrent.length + 1}`,
      filename: `script_${savedCurrent.length + 1}.py`,
      pythonCode: '',
      javaCode: '',
      javaTargetVersion: settings.defaultJavaVersion || 'Java 21 LTS',
    };
    setWorkspaceFiles([...savedCurrent, nextFile]);
    setActiveFileId(newId);
    setConversionTitle(nextFile.title);
    setPythonCode('');
    setJavaCode('');
    setExecutionStdout('');
    setVerificationReport(null);
    setActiveView('studio');
    showToast('Created clean conversion workspace');
  };

  const handleDeleteWorkspaceFile = (fileId) => {
    if (workspaceFiles.length <= 1) return;
    const remaining = workspaceFiles.filter((f) => f.id !== fileId);
    setWorkspaceFiles(remaining);
    if (fileId === activeFileId && remaining[0]) {
      setActiveFileId(remaining[0].id);
      setConversionTitle(remaining[0].title);
      setPythonCode(remaining[0].pythonCode);
      setJavaCode(remaining[0].javaCode);
    }
  };

  const saveCurrentSnapshot = (pySrc = pythonCode, jSrc = javaCode, statusLabel = null) => {
    if (!pySrc.trim()) return;
    const newEntry = {
      id: `hist_${Date.now()}`,
      label:
        conversionTitle !== 'Untitled conversion'
          ? conversionTitle
          : pySrc.split('\n').find((l) => l.trim())?.trim().slice(0, 42) || 'Python Script',
      pythonCode: pySrc,
      javaCode: jSrc,
      javaTargetVersion,
      ...(statusLabel ? { verifiedStatus: statusLabel } : {}),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setHistory((prev) => {
      const next = [newEntry, ...prev.filter((h) => h.pythonCode !== pySrc)].slice(0, 25);
      try { localStorage.setItem(historyStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
    if (authUser) {
      fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: newEntry.label,
          pythonCode: pySrc,
          javaCode: jSrc,
          javaTargetVersion,
          verifiedStatus: statusLabel || null,
        }),
      }).catch(() => {});
    }
    showToast('Saved conversion to history');
  };

  // History CRUD
  const handleRenameHistory = async (id, newLabel) => {
    const clean = String(newLabel || '').trim().slice(0, 80);
    if (!clean) return;
    setHistory((prev) => {
      const updated = prev.map((h) => (h.id === id ? { ...h, label: clean } : h));
      try { localStorage.setItem(historyStorageKey, JSON.stringify(updated)); } catch {}
      return updated;
    });
    if (authUser && !String(id).startsWith('hist_')) {
      fetch('/api/history', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, label: clean }),
      }).catch(() => {});
    }
    showToast('Renamed project');
  };

  const handleDeleteHistory = async (id) => {
    setHistory((prev) => {
      const updated = prev.filter((h) => h.id !== id);
      try { localStorage.setItem(historyStorageKey, JSON.stringify(updated)); } catch {}
      return updated;
    });
    if (authUser && !String(id).startsWith('hist_')) {
      fetch('/api/history', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      }).catch(() => {});
    }
    showToast('Deleted project from history');
  };

  const handleDuplicateHistory = (item) => {
    const copy = {
      ...item,
      id: `hist_${Date.now()}`,
      label: `${item.label} (Copy)`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setHistory((prev) => {
      const next = [copy, ...prev].slice(0, 25);
      try { localStorage.setItem(historyStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
    showToast('Duplicated snapshot');
  };

  const handleToggleFavorite = (id) => {
    setHistory((prev) => {
      const next = prev.map((h) => (h.id === id ? { ...h, favorite: !h.favorite } : h));
      try { localStorage.setItem(historyStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const recordWebhookDelivery = async (eventType, statusCode, pySnippet, javaSnippet, latencyMs, serverDelivery = null) => {
    if (serverDelivery?.headers && serverDelivery?.payload) {
      const entry = {
        id: serverDelivery.delivery_id || `wh_${Date.now()}`,
        statusCode: serverDelivery.status_code ?? statusCode,
        eventType: serverDelivery.headers['X-Event-Type'] || eventType,
        timestamp: serverDelivery.headers['X-Timestamp'] || new Date().toISOString(),
        targetUrl: serverDelivery.target_url || webhookEndpointUrl,
        headers: serverDelivery.headers,
        payload: serverDelivery.payload,
      };
      setWebhookDeliveries((prev) => [entry, ...prev]);
      setSelectedWebhookIndex(0);
      return entry;
    }

    const result = await studioDispatchWebhookAction({
      webhookUrl: webhookEndpointUrl,
      eventType,
      pythonCode: pySnippet,
      javaCode: javaSnippet,
      latencyMs,
      customSecret: webhookSigningSecret,
    });
    if (result?.status === 401 || result?.code === 'AUTH_REQUIRED') return null;
    if (result?.entry) {
      setWebhookDeliveries((prev) => [result.entry, ...prev]);
      setSelectedWebhookIndex(0);
      return result.entry;
    }
    return null;
  };

  const handleRepairJava = async (
    pyCode = pythonCode,
    jCode = javaCode,
    compilerErr = verificationReport?.java?.compilerError || '',
    mismatchNote = verificationReport?.status === 'behavioral_mismatch'
      ? `Python output: ${verificationReport?.python?.stdout || ''}\nJava output: ${verificationReport?.java?.stdout || ''}`
      : '',
    stdinVal = programStdin
  ) => {
    if (!pyCode?.trim() || !jCode?.trim() || isRepairing) return null;
    const captureEpoch = authEpochRef.current;
    setIsRepairing(true);
    try {
      const res = await fetch('/api/v1/repair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          python_code: pyCode,
          java_code: jCode,
          compiler_error: compilerErr,
          mismatch_note: mismatchNote,
          stdin: stdinVal,
          java_version: javaTargetVersion.replace(/[^0-9]/g, '') || '21',
        }),
      });
      const rep = await res.json();
      if (authEpochRef.current !== captureEpoch) return null;
      if (rep?.repaired && rep.javaCode) {
        applyJavaChangeWithUndo(rep.javaCode);
        if (rep.verification) {
          setVerificationReport({ ...rep.verification, repairedAttempts: rep.attempts || [] });
          if (rep.verification?.python?.ok) {
            setExecutionStdout(rep.verification.python.stdout || '');
          }
        }
        showToast(`Auto-repaired (${rep.attempts?.length || 1} javac pass)`);
      } else {
        showToast('No automatic patch could fix remaining issue');
      }
      return rep;
    } catch {
      if (authEpochRef.current === captureEpoch) showToast('Repair request failed');
      return null;
    } finally {
      setIsRepairing(false);
    }
  };

  const runVerification = async (pyCode, jCode, stdinVal = '', casesOverride = multiTestCases) => {
    if (!pyCode?.trim() || !jCode?.trim()) return null;
    const captureEpoch = authEpochRef.current;
    const ctrl = new AbortController();
    cancelRef.current.abortController = ctrl;
    setIsVerifying(true);
    try {
      const payload = {
        python_code: pyCode,
        java_code: jCode,
        stdin: stdinVal,
        java_version: javaTargetVersion.replace(/[^0-9]/g, '') || '21',
      };
      if (Array.isArray(casesOverride) && casesOverride.length > 0) {
        payload.test_cases = casesOverride;
      }
      const res = await fetch('/api/v1/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      if (cancelRef.current.cancelled || authEpochRef.current !== captureEpoch) return null;
      const data = await res.json();
      if (authEpochRef.current !== captureEpoch) return null;
      setVerificationReport(data);
      if (data?.status) {
        setHistory((prev) => {
          const updated = prev.map((item, i) =>
            i === 0 && item.pythonCode === pyCode ? { ...item, verifiedStatus: data.status } : item
          );
          try { localStorage.setItem(historyStorageKey, JSON.stringify(updated)); } catch {}
          return updated;
        });
      }
      if (data?.python?.ok && typeof data.python.stdout === 'string') {
        setExecutionStdout(data.python.stdout);
      }
      if (data?.status === 'compilation_failed' && data.java?.compilerError) {
        await handleRepairJava(pyCode, jCode, data.java.compilerError, '', stdinVal);
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError') {
        showToast('Verification cancelled');
        return null;
      }
      const fallbackErr = {
        status: 'inconclusive',
        compilationPassed: false,
        outputMatch: false,
        passedCases: 0,
        totalCases: 1,
        summary: 'Unable to reach execution sandbox.',
      };
      setVerificationReport(fallbackErr);
      return fallbackErr;
    } finally {
      setIsVerifying(false);
    }
  };

  const handleCancelTranspile = () => {
    cancelRef.current.cancelled = true;
    if (cancelRef.current.abortController) {
      cancelRef.current.abortController.abort();
    }
    setIsTranspiling(false);
    setIsVerifying(false);
    showToast('Conversion cancelled');
  };

  const handleTranspile = async ({ verify = true } = {}) => {
    const trimmed = pythonCode.trim();
    if (!trimmed) {
      showToast('Paste or upload Python code to convert');
      return;
    }

    cancelRef.current = { cancelled: false, abortController: null };
    const captureEpoch = authEpochRef.current;
    setIsTranspiling(true);
    const startTime = performance.now();
    const targetJava = javaTargetVersion.replace(/[^0-9]/g, '') || '21';

    try {
      const actionRes = await studioTranspileAction({
        pythonCode,
        javaVersion: targetJava,
        webhookUrl: webhookEndpointUrl,
        bypassCache,
        additionalInstructions,
        conversionMode,
        conversionConfig,
      });

      if (cancelRef.current.cancelled || authEpochRef.current !== captureEpoch) return;

      if (typeof actionRes?.guestRemaining === 'number') {
        setGuestRemaining(actionRes.guestRemaining);
      }

      if (actionRes?.ok && actionRes?.data?.java_code) {
        const javaResult = actionRes.data.java_code;
        applyJavaChangeWithUndo(javaResult);
        setExecutionStdout(computeProgramStdout(pythonCode));
        setVerificationReport(null);
        if (actionRes.self_healing) setSelfHealing(actionRes.self_healing);

        const elapsedMs = Math.max(10, Math.round(performance.now() - startTime));
        saveCurrentSnapshot(pythonCode, javaResult);
        void recordWebhookDelivery(
          'code.conversion.completed',
          actionRes?.webhook_delivery?.status_code || 200,
          pythonCode,
          javaResult,
          elapsedMs,
          actionRes?.webhook_delivery || null
        );

        showToast(`Converted to ${javaTargetVersion}`);
        setIsTranspiling(false);
        if (verify && !cancelRef.current.cancelled) {
          await runVerification(pythonCode, javaResult, programStdin);
        }
      } else if (actionRes?.status === 401 || actionRes?.code === 'AUTH_REQUIRED') {
        promptSignIn(actionRes?.error || 'Sign in to continue unlimited AI conversions.');
      } else {
        showToast(actionRes?.error || 'Conversion rejected');
      }
    } catch (err) {
      showToast(`Error: ${err.message}`);
    } finally {
      setIsTranspiling(false);
    }
  };

  const handleClearEditor = () => {
    setPythonCode('');
    setJavaCode('');
    setExecutionStdout('');
    setVerificationReport(null);
    showToast('Editors cleared');
  };

  const handleDownloadJava = () => {
    const clsName = (conversionConfig?.className || 'Solution').trim() || 'Solution';
    const blob = new Blob([javaCode || '// Empty'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clsName}.java`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${clsName}.java`);
  };

  const handleGenerateStandaloneTests = async () => {
    if (!pythonCode.trim()) return;
    setIsGeneratingTests(true);
    try {
      const res = await fetch('/api/v1/intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate-tests',
          python_code: pythonCode,
          java_code: javaCode || '// empty',
          verification_report: verificationReport,
          java_version: javaTargetVersion.replace(/[^0-9]/g, '') || '21',
        }),
      });
      const data = await res.json();
      if (data?.testCode) setGeneratedUnitTest(data.testCode);
    } finally {
      setIsGeneratingTests(false);
    }
  };

  // Keyboard shortcuts
  const actionsRef = useRef({ handleTranspile });
  useEffect(() => {
    actionsRef.current = { handleTranspile };
  });

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        actionsRef.current.handleTranspile({ verify: true });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commands = useMemo(
    () => [
      { id: 'dashboard', category: 'View', label: 'Open Dashboard', run: () => setActiveView('dashboard') },
      { id: 'studio', category: 'View', label: 'Open Conversion Studio', run: () => setActiveView('studio') },
      { id: 'convert-verify', category: 'Run', label: 'Convert & Verify Code', shortcut: '⌘↵', disabled: !pythonCode.trim(), run: () => handleTranspile({ verify: true }) },
      { id: 'verification', category: 'View', label: 'Open Verification Studio', run: () => setActiveView('verification') },
      { id: 'assistant', category: 'AI', label: 'Open AI Assistant', run: () => setActiveView('assistant') },
      { id: 'analysis', category: 'View', label: 'Open Code Analysis', run: () => setActiveView('analysis') },
      { id: 'history', category: 'View', label: 'Open Projects & History', run: () => setActiveView('history') },
      { id: 'new-conv', category: 'File', label: 'New Blank Conversion', run: handleCreateWorkspaceFile },
      { id: 'toggle-theme', category: 'Theme', label: settings.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', run: () => updateSetting('theme', settings.theme === 'dark' ? 'light' : 'dark') },
      { id: 'settings', category: 'View', label: 'Open Settings', run: () => setActiveView('settings') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pythonCode, settings.theme]
  );

  // API Gateway handlers
  const generatedCurl = useMemo(() => {
    const clean = (pgRequestBody || '').replace(/\n/g, ' ');
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://py2java-transpiler.vercel.app';
    return `curl -X POST ${origin}/api/v1/convert \\\n  -H "Content-Type: application/json" \\\n  -H "x-api-key: ${pgApiKey || '<YOUR_APP_API_KEY>'}" \\\n  -d '${clean}'`;
  }, [pgApiKey, pgRequestBody]);

  const handleLoadScenario = (scenario) => {
    if (scenario === 'valid') {
      setPgRequestBody(JSON.stringify({ source_language: 'python', target_language: 'java', java_version: '21', python_code: 'print(2 + 2)', webhook_url: webhookEndpointUrl }, null, 2));
    } else if (scenario === 'unauthorized') {
      setPgApiKey('invalid-key');
    } else if (scenario === 'badrequest') {
      setPgRequestBody(JSON.stringify({ source_language: 'python', target_language: 'java', python_code: '  ' }, null, 2));
    }
  };

  const handleExecutePlayground = async () => {
    setIsPgLoading(true);
    try {
      let parsedBody;
      try {
        parsedBody = JSON.parse(pgRequestBody);
      } catch (err) {
        setPgStatusBadge({ code: 400, text: '400 Bad Request', color: 'amber' });
        setPgResponseBody(JSON.stringify({ error: 'Malformed JSON', message: err.message }, null, 2));
        return;
      }
      const start = performance.now();
      const res = await fetch('/api/v1/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': pgApiKey },
        body: pgRequestBody,
      });
      const data = await res.json();
      setPgResponseLatency(Math.max(5, Math.round(performance.now() - start)));
      setPgStatusBadge({ code: res.status, text: `${res.status}`, color: res.ok ? 'emerald' : 'rose' });
      setPgResponseHeaders({ 'content-type': 'application/json', 'x-cache': res.headers.get('x-cache') || 'MISS' });
      setPgResponseBody(JSON.stringify(data, null, 2));
      if (res.ok) {
        void recordWebhookDelivery('code.conversion.completed', 200, parsedBody.python_code || '', data?.data?.java_code || '', 20, data?.webhook_delivery || null);
      }
    } finally {
      setIsPgLoading(false);
    }
  };

  const syncedWorkspaceFiles = useMemo(
    () =>
      workspaceFiles.map((f) =>
        f.id === activeFileId
          ? { ...f, title: conversionTitle, pythonCode, javaCode, javaTargetVersion }
          : f
      ),
    [workspaceFiles, activeFileId, conversionTitle, pythonCode, javaCode, javaTargetVersion]
  );

  return (
    <div
      data-theme={settings.theme}
      data-accent={settings.accent || 'orange'}
      className={`min-h-screen flex flex-col antialiased ${settings.reducedMotion ? 'reduced-motion' : ''}`}
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-main)' }}
    >
      {/* Top Bar (hidden on Landing Hero, which has its own navbar) */}
      {activeView !== 'landing' && (
        <Navigation
          theme={settings.theme}
          onToggleTheme={() => updateSetting('theme', settings.theme === 'dark' ? 'light' : 'dark')}
          onOpenHome={() => setActiveView('landing')}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenSettings={() => setActiveView('settings')}
          onOpenVerification={() => setActiveView('verification')}
          verificationReport={verificationReport}
          authUser={authUser}
          onLogout={handleLogout}
        />
      )}

      {activeView === 'landing' ? (
        <LandingHeroView
          authUser={authUser}
          onStartConverting={() => setActiveView('studio')}
          onOpenDashboard={() => setActiveView('dashboard')}
        />
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row min-h-[calc(100vh-3rem)]">
          <SidebarRail
            activeView={activeView}
            setActiveView={setActiveView}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          />

          <main className="flex-1 p-3 sm:p-4 lg:p-6 overflow-y-auto min-w-0 max-w-[1600px] w-full mx-auto">
            {activeView === 'dashboard' && (
              <DashboardWorkspaceView
                key={`dash:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                authUser={authUser}
                history={history}
                workspaceFiles={syncedWorkspaceFiles}
                verificationReport={verificationReport}
                guestRemaining={guestRemaining}
                onNewConversion={handleCreateWorkspaceFile}
                onOpenStudio={() => setActiveView('studio')}
                onOpenAssistant={() => setActiveView('assistant')}
                onOpenHistory={() => setActiveView('history')}
                onOpenAnalysis={() => setActiveView('analysis')}
                onRestoreHistory={(entry) => {
                  setConversionTitle(entry.label || 'Untitled conversion');
                  setPythonCode(entry.pythonCode || '');
                  setJavaCode(entry.javaCode || '');
                  if (entry.javaTargetVersion) setJavaTargetVersion(entry.javaTargetVersion);
                  setExecutionStdout(computeProgramStdout(entry.pythonCode));
                }}
              />
            )}

            {activeView === 'studio' && (
              <TranspilerStudio
                key={`studio:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                conversionTitle={conversionTitle}
                onChangeTitle={setConversionTitle}
                pythonCode={pythonCode}
                setPythonCode={(val) => {
                  setPythonCode(val);
                  if (verificationReport) setVerificationReport(null);
                  if (generatedUnitTest) setGeneratedUnitTest('');
                }}
                javaCode={javaCode}
                setJavaCode={(val) => {
                  setJavaCode(val);
                  if (verificationReport) setVerificationReport(null);
                  if (generatedUnitTest) setGeneratedUnitTest('');
                }}
                javaTargetVersion={javaTargetVersion}
                setJavaTargetVersion={setJavaTargetVersion}
                conversionMode={conversionMode}
                setConversionMode={setConversionMode}
                conversionConfig={conversionConfig}
                setConversionConfig={setConversionConfig}
                additionalInstructions={additionalInstructions}
                setAdditionalInstructions={setAdditionalInstructions}
                isTranspiling={isTranspiling}
                onTranspile={handleTranspile}
                onCancelTranspile={handleCancelTranspile}
                onNewConversion={handleCreateWorkspaceFile}
                onSaveProject={() => saveCurrentSnapshot(pythonCode, javaCode, verificationReport?.status || null)}
                onClearEditor={handleClearEditor}
                executionStdout={executionStdout}
                onDownloadJava={handleDownloadJava}
                copyToClipboard={copyToClipboard}
                copiedId={copiedId}
                bypassCache={bypassCache}
                setBypassCache={setBypassCache}
                selfHealing={selfHealing}
                verificationReport={verificationReport}
                isVerifying={isVerifying}
                isRepairing={isRepairing}
                onRepairJava={() => handleRepairJava()}
                onApplyJavaEdit={applyJavaChangeWithUndo}
                onInsertJavaSelection={handleInsertJavaSelection}
                canUndoJava={Boolean(previousJavaCode)}
                onUndoJava={handleUndoJava}
                canRedoJava={Boolean(redoJavaCode)}
                onRedoJava={handleRedoJava}
                programStdin={programStdin}
                setProgramStdin={setProgramStdin}
                multiTestCases={multiTestCases}
                setMultiTestCases={setMultiTestCases}
                onVerifyOnly={() => runVerification(pythonCode, javaCode, programStdin, multiTestCases)}
                selectedPython={selectedPython}
                onSelectPython={setSelectedPython}
                settings={settings}
                autoSaveStatus={autoSaveStatus}
                history={history}
                onRestoreHistory={(entry) => {
                  setConversionTitle(entry.label || 'Untitled conversion');
                  setPythonCode(entry.pythonCode || '');
                  setJavaCode(entry.javaCode || '');
                  if (entry.javaTargetVersion) setJavaTargetVersion(entry.javaTargetVersion);
                  setExecutionStdout(computeProgramStdout(entry.pythonCode));
                  setVerificationReport(null);
                  showToast('Restored from history');
                }}
                onToggleAssistant={() => setActiveView('assistant')}
              />
            )}

            {activeView === 'assistant' && (
              <AssistantWorkspaceView
                key={`assistant:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                pythonCode={pythonCode}
                javaCode={javaCode}
                selectedPython={selectedPython}
                javaVersion={javaTargetVersion}
                verificationReport={verificationReport}
                onApplyJavaEdit={(code) => {
                  applyJavaChangeWithUndo(code);
                  showToast('Applied assistant suggestion');
                }}
              />
            )}

            {activeView === 'verification' && (
              <VerificationStudioView
                key={`verify:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                pythonCode={pythonCode}
                javaCode={javaCode}
                javaVersion={javaTargetVersion}
                verificationReport={verificationReport}
                isVerifying={isVerifying}
                isRepairing={isRepairing}
                onVerify={() => runVerification(pythonCode, javaCode, programStdin, multiTestCases)}
                onRepair={() => handleRepairJava()}
              />
            )}

            {activeView === 'files' && (
              <FilesWorkspaceView
                key={`files:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                files={syncedWorkspaceFiles}
                activeFileId={activeFileId}
                onSelectFile={handleSelectWorkspaceFile}
                onCreateFile={handleCreateWorkspaceFile}
                onDeleteFile={handleDeleteWorkspaceFile}
                onOpenConverter={() => setActiveView('studio')}
              />
            )}

            {activeView === 'history' && (
              <HistoryWorkspaceView
                key={`history:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                authUser={authUser}
                history={history}
                workspaceFiles={syncedWorkspaceFiles}
                activeFileId={activeFileId}
                onSelectFile={handleSelectWorkspaceFile}
                onCreateFile={handleCreateWorkspaceFile}
                onOpenStudio={() => setActiveView('studio')}
                onRestoreHistory={(entry) => {
                  setConversionTitle(entry.label || 'Untitled conversion');
                  setPythonCode(entry.pythonCode || '');
                  setJavaCode(entry.javaCode || '');
                  if (entry.javaTargetVersion) setJavaTargetVersion(entry.javaTargetVersion);
                  setExecutionStdout(computeProgramStdout(entry.pythonCode));
                  showToast('Loaded saved conversion');
                }}
                onRenameHistory={handleRenameHistory}
                onDeleteHistory={handleDeleteHistory}
                onDuplicateHistory={handleDuplicateHistory}
                onToggleFavorite={handleToggleFavorite}
              />
            )}

            {activeView === 'tests' && (
              <TestsWorkspaceView
                key={`tests:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                javaCode={javaCode}
                generatedUnitTest={generatedUnitTest || (javaCode.trim() ? generateJUnitTestSuite({ javaCode, verificationReport }) : '')}
                verificationReport={verificationReport}
                isGenerating={isGeneratingTests}
                onGenerateTests={handleGenerateStandaloneTests}
                onDownloadJUnit={() => {
                  const content = generatedUnitTest || generateJUnitTestSuite({ javaCode, verificationReport });
                  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = 'SolutionTest.java';
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
                onBackToStudio={() => setActiveView('studio')}
              />
            )}

            {activeView === 'comparison' && (
              <CodeComparisonView
                key={`cmp:${sessionEpoch}:${resolvedUserId || 'guest'}`}
                pythonCode={pythonCode}
                javaCode={javaCode}
                onEditPython={(val) => {
                  setPythonCode(val);
                  if (verificationReport) setVerificationReport(null);
                }}
                onRunConvert={() => handleTranspile({ verify: true })}
                isTranspiling={isTranspiling}
              />
            )}

            {activeView === 'analysis' && (
              <AnalysisWorkspaceView key={`analysis:${sessionEpoch}:${resolvedUserId || 'guest'}`} pythonCode={pythonCode} javaCode={javaCode} />
            )}

            {activeView === 'learning' && (
              <LearningWorkspaceView
                onLoadExerciseToStudio={(topic) => {
                  setConversionTitle(topic.title);
                  setPythonCode(topic.pyExample);
                  setJavaCode('');
                  setVerificationReport(null);
                  setActiveView('studio');
                  showToast(`Loaded exercise: ${topic.title}`);
                }}
              />
            )}

            {activeView === 'playground' && (
              <div className="space-y-5">
                <ApiPlayground
                  pgApiKey={pgApiKey}
                  setPgApiKey={setPgApiKey}
                  pgRequestBody={pgRequestBody}
                  setPgRequestBody={setPgRequestBody}
                  pgStatusBadge={pgStatusBadge}
                  pgResponseLatency={pgResponseLatency}
                  pgResponseHeaders={pgResponseHeaders}
                  pgResponseBody={pgResponseBody}
                  isPgLoading={isPgLoading}
                  onExecuteRequest={handleExecutePlayground}
                  onLoadScenario={handleLoadScenario}
                  generatedCurl={generatedCurl}
                  copyToClipboard={copyToClipboard}
                  copiedId={copiedId}
                />
                <WebhookInspector
                  webhookEndpointUrl={webhookEndpointUrl}
                  setWebhookEndpointUrl={setWebhookEndpointUrl}
                  webhookSigningSecret={webhookSigningSecret}
                  setWebhookSigningSecret={setWebhookSigningSecret}
                  webhookEventTopic={webhookEventTopic}
                  setWebhookEventTopic={setWebhookEventTopic}
                  webhookDeliveries={webhookDeliveries}
                  selectedWebhookIndex={selectedWebhookIndex}
                  setSelectedWebhookIndex={setSelectedWebhookIndex}
                  onTriggerManualWebhook={async () => {
                    const entry = await recordWebhookDelivery(webhookEventTopic, 200, pythonCode, javaCode, 25, null);
                    if (entry) showToast(`Webhook dispatched (HTTP ${entry.statusCode})`);
                  }}
                  onClearLogs={() => {
                    setWebhookDeliveries([]);
                    setSelectedWebhookIndex(0);
                  }}
                  onReplayWebhook={(idx) => {
                    const orig = webhookDeliveries[idx];
                    if (orig) void recordWebhookDelivery(`${orig.eventType}.replay`, 200, pythonCode, javaCode, 20, null);
                  }}
                  copyToClipboard={copyToClipboard}
                  copiedId={copiedId}
                />
              </div>
            )}

            {activeView === 'settings' && (
              <SettingsWorkspaceView
                settings={settings}
                onUpdateSetting={updateSetting}
                onClearLocalData={handleClearLocalData}
                onSavedToast={() => showToast('Studio settings saved')}
              />
            )}
          </main>
        </div>
      )}

      <CommandPalette open={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} commands={commands} />
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} returnTo="/" reason={authPromptReason} />

      <div
        className={`fixed bottom-4 right-4 z-50 transition-all duration-150 pointer-events-none t-surface px-3.5 py-2 flex items-center gap-2 text-xs font-mono ${
          toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-12 opacity-0'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
