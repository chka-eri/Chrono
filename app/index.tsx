import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { GestureHandlerRootView, Swipeable } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const STORAGE_ENTRIES = '@Chrono:entries';
const STORAGE_PROJECTS = '@Chrono:projects';

const PROJECT_COLORS = ['#6C63FF', '#F4A261', '#2A9D8F', '#E63946', '#E9C46A', '#B56576', '#0077B6', '#7209B7'];

type Project = { id: string; name: string; color: string };
type Entry = { id: string; projectId: string; start: number; end: number; duration: number };

const lightColors: Record<string, string> = {
  bg: '#F0F4F8', surface: 'rgba(255,255,255,0.8)', surfaceBorder: 'rgba(0,0,0,0.06)',
  text: '#1A1A2E', textSecondary: '#6B7B8D', primary: '#6C63FF', primaryGlow: 'rgba(108,99,255,0.12)',
  cardShadow: '#6C63FF', headerBg: '#6C63FF', inputBg: 'rgba(108,99,255,0.06)',
  white: '#FFFFFF', danger: '#E63946', dangerBg: 'rgba(230,57,70,0.12)',
};

const darkColors: Record<string, string> = {
  bg: '#111820', surface: 'rgba(255,255,255,0.06)', surfaceBorder: 'rgba(255,255,255,0.08)',
  text: '#F0F0F8', textSecondary: '#8B9BAD', primary: '#8B83FF', primaryGlow: 'rgba(139,131,255,0.15)',
  cardShadow: '#000000', headerBg: '#4A42D4', inputBg: 'rgba(255,255,255,0.05)',
  white: '#FFFFFF', danger: '#E63946', dangerBg: 'rgba(230,57,70,0.2)',
};

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function todayRange(): [number, number] {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return [start.getTime(), now.getTime()];
}

function ScaleButton({ onPress, style, children, haptic, ...props }: any) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={() => { if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress?.(); }}
        onPressIn={() => { scale.value = withSpring(0.93, { damping: 14, stiffness: 250 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 14, stiffness: 250 }); }}
        {...props}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export default function HomeScreen() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const colors = useMemo(() => (isDark ? darkColors : lightColors), [isDark]);

  const [projects, setProjects] = useState<Project[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeStart, setActiveStart] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [showAddProject, setShowAddProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_PROJECTS).then((s) => { if (s) setProjects(JSON.parse(s)); });
    AsyncStorage.getItem(STORAGE_ENTRIES).then((s) => { if (s) setEntries(JSON.parse(s)); });
  }, []);

  useEffect(() => {
    if (activeStart) {
      timerRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - activeStart) / 1000));
      }, 200);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [activeStart]);

  const persistProjects = useCallback(async (p: Project[]) => {
    setProjects(p); await AsyncStorage.setItem(STORAGE_PROJECTS, JSON.stringify(p));
  }, []);

  const persistEntries = useCallback(async (e: Entry[]) => {
    setEntries(e); await AsyncStorage.setItem(STORAGE_ENTRIES, JSON.stringify(e));
  }, []);

  const addProject = () => {
    const n = newProjectName.trim();
    if (!n) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    persistProjects([...projects, { id: Date.now().toString(), name: n, color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length] }]);
    setNewProjectName(''); setShowAddProject(false);
  };

  const startTimer = (projectId: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (activeStart) stopTimer();
    setActiveProjectId(projectId);
    setActiveStart(Date.now());
    setElapsed(0);
  };

  const stopTimer = () => {
    if (!activeStart || !activeProjectId) return;
    const end = Date.now();
    const dur = Math.floor((end - activeStart) / 1000);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    persistEntries([...entries, { id: Date.now().toString(), projectId: activeProjectId, start: activeStart, end, duration: dur }]);
    setActiveProjectId(null);
    setActiveStart(null);
    setElapsed(0);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const deleteEntry = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    persistEntries(entries.filter((e) => e.id !== id));
  };

  const [todayStart, todayEnd] = todayRange();
  const todayEntries = useMemo(() => entries.filter((e) => e.start >= todayStart && e.start <= todayEnd), [entries, todayStart, todayEnd]);
  const todayTotal = useMemo(() => todayEntries.reduce((s, e) => s + e.duration, 0) + elapsed, [todayEntries, elapsed]);
  const weekEntries = useMemo(() => {
    const weekAgo = todayStart - 7 * 86400000;
    return entries.filter((e) => e.start >= weekAgo);
  }, [entries, todayStart]);
  const weekTotal = useMemo(() => weekEntries.reduce((s, e) => s + e.duration, 0) + elapsed, [weekEntries, elapsed]);

  const activeProject = projects.find((p) => p.id === activeProjectId);

  const s = useMemo(() => ({
    container: { flex: 1, backgroundColor: colors.bg },
    headerSection: {
      backgroundColor: colors.headerBg, paddingTop: 16, paddingBottom: 20, paddingHorizontal: 20,
      borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
      ...Platform.select({ ios: { shadowColor: colors.headerBg, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.35, shadowRadius: 28 }, android: { elevation: 12 } }),
    },
    headerRow: { flexDirection: 'row' as any, alignItems: 'center', justifyContent: 'space-between' },
    headerTitle: { fontSize: 26, fontWeight: '800', color: colors.white, letterSpacing: -0.5 },
    headerSub: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 1, fontWeight: '500' },
    headerCircle: { position: 'absolute' as any, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
    statsRow: { flexDirection: 'row' as any, paddingHorizontal: 16, gap: 8, marginTop: -10, marginBottom: 8 },
    statCard: {
      flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 12, alignItems: 'center',
      ...Platform.select({ ios: { shadowColor: colors.cardShadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: isDark ? 0.25 : 0.06, shadowRadius: 14 }, android: { elevation: 4 } }),
    },
    statValue: { fontSize: 20, fontWeight: '800', color: colors.primary, fontVariant: ['tabular-nums'] as any },
    statLabel: { fontSize: 10, color: colors.textSecondary, fontWeight: '600', marginTop: 2 },
    timerSection: {
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder,
      borderRadius: 20, padding: 18, marginHorizontal: 16, marginTop: 12,
      ...Platform.select({ ios: { shadowColor: colors.cardShadow, shadowOffset: { width: 0, height: 8 }, shadowOpacity: isDark ? 0.3 : 0.08, shadowRadius: 20 }, android: { elevation: 6 } }),
    },
    timerDisplay: { fontSize: 48, fontWeight: '200', color: colors.text, textAlign: 'center' as any, fontVariant: ['tabular-nums'] as any },
    projectRow: { flexDirection: 'row' as any, flexWrap: 'wrap' as any, gap: 6, marginTop: 12 },
    projectChip: {
      paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14,
      flexDirection: 'row' as any, alignItems: 'center', gap: 6, borderWidth: 1.5,
    },
    activeDot: { width: 10, height: 10, borderRadius: 5 },
    entryCard: {
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder,
      borderRadius: 16, padding: 14, marginBottom: 8, flexDirection: 'row' as any, alignItems: 'center',
      ...Platform.select({ ios: { shadowColor: colors.cardShadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: isDark ? 0.2 : 0.04, shadowRadius: 10 }, android: { elevation: 2 } }),
    },
    entryDot: { width: 4, height: 40, borderRadius: 2, marginRight: 12 },
    entryContent: { flex: 1 },
    entryProject: { fontSize: 15, fontWeight: '700', color: colors.text },
    entryTime: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
    entryDuration: { fontSize: 16, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] as any },
    sectionHeader: { flexDirection: 'row' as any, justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text, letterSpacing: 0.3 },
    listContent: { paddingHorizontal: 16, paddingBottom: 24 },
    addBtn: {
      width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryGlow,
      alignItems: 'center', justifyContent: 'center',
    },
    modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalCard: {
      backgroundColor: isDark ? 'rgba(20,25,35,0.95)' : 'rgba(255,255,255,0.95)',
      borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24,
      paddingBottom: Platform.OS === 'ios' ? 40 : 24,
      borderWidth: 1, borderColor: colors.surfaceBorder,
    },
    modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 16 },
    input: {
      borderWidth: 1, borderColor: colors.primaryGlow, borderRadius: 14, padding: 14,
      fontSize: 16, color: colors.text, backgroundColor: colors.inputBg,
    },
    saveBtn: {
      marginTop: 14, backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 14,
      alignItems: 'center',
    },
    saveBtnText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  }) as Record<string, any>, [colors, isDark]);

  const renderEntry = ({ item }: { item: Entry }) => {
    const proj = projects.find((p) => p.id === item.projectId);
    return (
      <Animated.View entering={FadeInDown.springify().damping(18).stiffness(140)}>
        <Swipeable
          renderRightActions={() => (
            <View style={{ marginLeft: 8, borderRadius: 16, justifyContent: 'center', alignItems: 'center', width: 72, backgroundColor: colors.danger }}>
              <Pressable onPress={() => deleteEntry(item.id)} style={{ padding: 12 }}>
                <MaterialCommunityIcons name="delete-outline" size={22} color={colors.white} />
              </Pressable>
            </View>
          )}
        >
          <View style={s.entryCard}>
            <View style={[s.entryDot, { backgroundColor: proj?.color || colors.primary }]} />
            <View style={s.entryContent}>
              <Text style={s.entryProject}>{proj?.name || 'Unknown'}</Text>
              <Text style={s.entryTime}>{formatTime(item.start)} – {formatTime(item.end)}</Text>
            </View>
            <Text style={s.entryDuration}>{formatDuration(item.duration)}</Text>
          </View>
        </Swipeable>
      </Animated.View>
    );
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
        <StatusBar style="light" />

        <View style={s.headerSection}>
          <View style={[s.headerCircle, { top: -30, right: -20, width: 120, height: 120 }]} />
          <View style={[s.headerCircle, { bottom: -30, left: -20, width: 140, height: 140 }]} />
          <View style={s.headerRow}>
            <View>
              <Text style={s.headerTitle}>Chrono</Text>
              <Text style={s.headerSub}>Track your time</Text>
            </View>
            <MaterialCommunityIcons name="timer-outline" size={24} color={colors.white} />
          </View>
        </View>

        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={s.statValue}>{formatDuration(todayTotal)}</Text>
            <Text style={s.statLabel}>Today</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statValue}>{formatDuration(weekTotal)}</Text>
            <Text style={s.statLabel}>This Week</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statValue}>{projects.length}</Text>
            <Text style={s.statLabel}>Projects</Text>
          </View>
        </View>

        <View style={s.timerSection}>
          <Text style={s.timerDisplay}>{formatDuration(elapsed)}</Text>
          <Text style={[s.statLabel, { textAlign: 'center', marginTop: 2 }]}>
            {activeProject ? `Tracking: ${activeProject.name}` : 'Select a project to start'}
          </Text>
          <View style={s.projectRow}>
            {projects.map((p) => (
              <Pressable key={p.id} onPress={() => activeProjectId === p.id ? stopTimer() : startTimer(p.id)}>
                <View style={[s.projectChip, {
                  borderColor: activeProjectId === p.id ? p.color : colors.surfaceBorder,
                  backgroundColor: activeProjectId === p.id ? p.color + '15' : colors.inputBg,
                }]}>
                  <View style={[s.activeDot, { backgroundColor: p.color }]} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: activeProjectId === p.id ? p.color : colors.text }}>
                    {p.name}
                  </Text>
                  {activeProjectId === p.id && (
                    <MaterialCommunityIcons name="stop-circle" size={16} color={p.color} />
                  )}
                </View>
              </Pressable>
            ))}
            <ScaleButton onPress={() => setShowAddProject(true)} style={s.addBtn} haptic>
              <MaterialCommunityIcons name="plus" size={20} color={colors.primary} />
            </ScaleButton>
          </View>
        </View>

        <View style={s.sectionHeader}>
          <Text style={s.sectionTitle}>Today&apos;s Entries</Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: '600' }}>{todayEntries.length} entries</Text>
        </View>

        <FlatList
          data={todayEntries}
          keyExtractor={(item) => item.id}
          renderItem={renderEntry}
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingTop: 24, opacity: 0.5 }}>
              <MaterialCommunityIcons name="timer-off-outline" size={40} color={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary, fontSize: 14, marginTop: 8, fontWeight: '500' }}>No entries today</Text>
            </View>
          }
        />

        <Modal visible={showAddProject} transparent animationType="slide" onRequestClose={() => setShowAddProject(false)}>
          <View style={s.modalOverlay}>
            <Pressable style={{ flex: 1 }} onPress={() => setShowAddProject(false)} />
            <View style={s.modalCard}>
              <Text style={s.modalTitle}>New Project</Text>
              <TextInput
                value={newProjectName} onChangeText={setNewProjectName}
                placeholder="Project name" placeholderTextColor={colors.textSecondary}
                style={s.input} autoFocus
              />
              <ScaleButton
                onPress={addProject}
                style={[s.saveBtn, { opacity: newProjectName.trim() ? 1 : 0.4 }]}
                haptic
              >
                <Text style={s.saveBtnText}>Add Project</Text>
              </ScaleButton>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}
