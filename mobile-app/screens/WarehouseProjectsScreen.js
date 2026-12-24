import React, { useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, FlatList,
  ActivityIndicator, Alert, SafeAreaView, TextInput, RefreshControl
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useResponsive } from '../hooks/useResponsive';
import { fetchConfirmProjects, formatDisplayDate } from '../services/warehouseApi';
import { getOfflineQueue, flushOfflineQueue } from '../services/offlineQueue';

export default function WarehouseProjectsScreen({ route, navigation }) {
  const mode = route?.params?.mode || 'pickup'; // 'discharge' | 'pickup'
  const { gridColumns, isTablet } = useResponsive();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState(mode === 'discharge' ? 'PENDING' : 'DISCHARGED'); // PENDING | DISCHARGED | ALL
  const [offlineCount, setOfflineCount] = useState(0);

  const loadProjects = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [items, queue] = await Promise.all([
        fetchConfirmProjects(),
        getOfflineQueue()
      ]);
      setProjects(items);
      setOfflineCount(queue.length);
    } catch (error) {
      Alert.alert('Erro ao carregar contentores', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProjects(false);
    }, [loadProjects])
  );

  const handleSyncOffline = async () => {
    const res = await flushOfflineQueue();
    setOfflineCount(res.remaining);
    Alert.alert(
      'Fila Offline',
      res.remaining === 0
        ? `✅ ${res.synced} operação(ões) sincronizada(s)!`
        : `Sincronizadas: ${res.synced} • Pendentes: ${res.remaining}`
    );
  };

  const filtered = projects.filter(p => {
    const hasDischarge = Boolean(String(p.dischargeDate || '').trim());
    if (tab === 'PENDING' && hasDischarge) return false;
    if (tab === 'DISCHARGED' && !hasDischarge) return false;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return String(p.name || '').toLowerCase().includes(q);
    }
    return true;
  });

  const openProject = (project) => {
    if (mode === 'discharge') {
      navigation.navigate('WarehouseDischarge', { project });
    } else {
      navigation.navigate('WarehouseGuides', { project });
    }
  };

  const accentColor = mode === 'discharge' ? '#0D9488' : '#7C3AED';

  const renderItem = ({ item }) => {
    const hasDischarge = Boolean(String(item.dischargeDate || '').trim());
    return (
      <TouchableOpacity
        style={[
          styles.projectCard,
          gridColumns > 1 && { flex: 1, marginHorizontal: 6 },
          { borderLeftColor: hasDischarge ? '#0D9488' : '#F59E0B' }
        ]}
        onPress={() => openProject(item)}
        activeOpacity={0.85}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.projectName} numberOfLines={1}>{item.name || 'Sem Nome'}</Text>
          <View style={[styles.badge, hasDischarge ? styles.badgeGreen : styles.badgeAmber]}>
            <Text style={[styles.badgeText, hasDischarge ? styles.badgeTextGreen : styles.badgeTextAmber]}>
              {hasDischarge ? 'DESCARREGADO' : 'POR DESCARREGAR'}
            </Text>
          </View>
        </View>

        <Text style={styles.projectInfo}>
          📅 Descarga: {hasDischarge ? formatDisplayDate(item.dischargeDate) : 'Ainda não iniciada'}
        </Text>
        <Text style={styles.projectInfo}>
          🔄 Última sync: {item.last_sync ? new Date(item.last_sync).toLocaleDateString('pt-PT') : '—'}
        </Text>

        <View style={styles.cardFooter}>
          <Text style={[styles.actionHint, { color: accentColor }]}>
            {mode === 'discharge' ? '📥 Abrir Conferência de Descarga →' : '📤 Abrir Saídas / Levantamento →'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={[styles.topControls, isTablet && styles.topControlsTablet]}>
        <TextInput
          style={styles.searchInput}
          placeholder="Pesquisar contentor / projeto (ex: 662, 2620)..."
          value={search}
          onChangeText={setSearch}
          placeholderTextColor="#94A3B8"
        />

        <View style={styles.tabRow}>
          {[
            { key: 'PENDING', label: 'Por Descarregar' },
            { key: 'DISCHARGED', label: 'Em Armazém' },
            { key: 'ALL', label: `Todos (${projects.length})` }
          ].map(t => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabBtn, tab === t.key && { backgroundColor: accentColor, borderColor: accentColor }]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {offlineCount > 0 && (
          <TouchableOpacity style={styles.offlineChip} onPress={handleSyncOffline}>
            <Text style={styles.offlineChipText}>📡 {offlineCount} pendente(s) offline — Toque para sincronizar</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={accentColor} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          key={`cols_${gridColumns}`}
          numColumns={gridColumns}
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadProjects(true)} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Nenhum contentor encontrado neste filtro.</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  topControls: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10
  },
  topControlsTablet: {
    paddingHorizontal: 24
  },
  searchInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0F172A'
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center'
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569'
  },
  tabTextActive: {
    color: '#FFFFFF'
  },
  offlineChip: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center'
  },
  offlineChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E'
  },
  listContent: {
    padding: 14,
    paddingBottom: 40
  },
  projectCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 14,
    marginBottom: 12,
    borderLeftWidth: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8
  },
  projectName: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
    flex: 1
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8
  },
  badgeGreen: { backgroundColor: '#DCFCE7' },
  badgeAmber: { backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 10, fontWeight: '800' },
  badgeTextGreen: { color: '#166534' },
  badgeTextAmber: { color: '#92400E' },
  projectInfo: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 3
  },
  cardFooter: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9'
  },
  actionHint: {
    fontSize: 13,
    fontWeight: '800'
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 60,
    fontSize: 15
  }
});
