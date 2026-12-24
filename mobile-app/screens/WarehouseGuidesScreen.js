import React, { useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, FlatList,
  ActivityIndicator, Alert, SafeAreaView, TextInput, RefreshControl
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useResponsive } from '../hooks/useResponsive';
import { readProjectSheet, parseWarehouseSheet } from '../services/warehouseApi';

export default function WarehouseGuidesScreen({ route, navigation }) {
  const { project } = route.params;
  const { gridColumns } = useResponsive();

  const [rawValues, setRawValues] = useState([]);
  const [rawNotes, setRawNotes] = useState([]);
  const [sheetMeta, setSheetMeta] = useState({ range: 'Sheet1!A1:AZ1000', sheetTitle: 'Sheet1' });
  const [parsed, setParsed] = useState({ clients: [], cols: {}, stats: { totalClients: 0, deliveredClients: 0 } });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('READY'); // READY | BLOCKED | DELIVERED | ALL

  const loadSheetData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const sheet = await readProjectSheet(project);
      setRawValues(sheet.values);
      setRawNotes(sheet.notes || []);
      setSheetMeta({ range: sheet.range, sheetTitle: sheet.sheetTitle });
      setParsed(parseWarehouseSheet(sheet.values, project));
    } catch (error) {
      Alert.alert('Erro', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [project]);

  useFocusEffect(
    useCallback(() => {
      loadSheetData(false);
    }, [loadSheetData])
  );

  const filtered = parsed.clients.filter(c => {
    if (filterMode === 'READY' && (c.allDelivered || !c.paymentCheck.isCleared)) return false;
    if (filterMode === 'BLOCKED' && (c.allDelivered || c.paymentCheck.isCleared)) return false;
    if (filterMode === 'DELIVERED' && !c.allDelivered) return false;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hitRef = c.items.some(it => it.ref.toLowerCase().includes(q) || it.cargo.toLowerCase().includes(q));
      return (
        c.name.toLowerCase().includes(q) ||
        c.idCode.toLowerCase().includes(q) ||
        c.no.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        hitRef
      );
    }
    return true;
  });

  const openPickup = (client) => {
    navigation.navigate('WarehouseDetail', {
      project,
      client,
      cols: parsed.cols,
      rawValues,
      rawNotes,
      sheetMeta
    });
  };

  const renderItem = ({ item }) => {
    const isCleared = item.paymentCheck.isCleared;
    const borderColor = item.allDelivered
      ? '#10B981'
      : isCleared
        ? '#7C3AED'
        : '#EF4444';

    return (
      <TouchableOpacity
        style={[
          styles.card,
          gridColumns > 1 && { flex: 1, marginHorizontal: 6 },
          { borderLeftColor: borderColor }
        ]}
        onPress={() => openPickup(item)}
        activeOpacity={0.85}
      >
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.clientTitle} numberOfLines={1}>#{item.no} • {item.name}</Text>
            <Text style={styles.clientSub}>
              ID: {item.idCode}{item.phone ? ` • 📞 ${item.phone}` : ''}
            </Text>
          </View>
          <View style={[
            styles.badge,
            item.allDelivered ? styles.badgeDone : isCleared ? styles.badgeReady : styles.badgeBlocked
          ]}>
            <Text style={[
              styles.badgeText,
              item.allDelivered ? styles.badgeTextDone : isCleared ? styles.badgeTextReady : styles.badgeTextBlocked
            ]}>
              {item.allDelivered ? '✓ ENTREGUE' : isCleared ? '🟢 LIBERADO' : '🔴 BLOQUEADO'}
            </Text>
          </View>
        </View>

        <Text style={styles.volSummary}>
          📦 {item.items.length} REF(s) • Total: {item.totalVol} VOL
          {item.partialDelivered ? ` • Entregue parcial: ${item.totalDelivered}/${item.totalVol}` : ''}
        </Text>

        {!item.allDelivered && !isCleared && (
          <View style={styles.blockBox}>
            <Text style={styles.blockText}>
              ⛔ {item.paymentCheck.pendingReasons.join(' • ')}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.summaryBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.projTitle}>Saídas • Contentor {project.name}</Text>
          <Text style={styles.projSub}>
            {parsed.stats.deliveredClients}/{parsed.stats.totalClients} clientes já entregues
          </Text>
        </View>
        <TouchableOpacity
          style={styles.switchBtn}
          onPress={() => navigation.replace('WarehouseDischarge', { project })}
        >
          <Text style={styles.switchBtnText}>📥 Descarga</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterBar}>
        <TextInput
          style={styles.searchInput}
          placeholder="Pesquisar cliente, ID, telefone ou REF/HF2..."
          value={search}
          onChangeText={setSearch}
          placeholderTextColor="#94A3B8"
        />
        <View style={styles.tabRow}>
          {[
            { k: 'READY', l: '🟢 Liberados' },
            { k: 'BLOCKED', l: '🔴 Bloqueados' },
            { k: 'DELIVERED', l: '✓ Entregues' },
            { k: 'ALL', l: 'Todos' }
          ].map(t => (
            <TouchableOpacity
              key={t.k}
              style={[styles.tabBtn, filterMode === t.k && styles.tabBtnActive]}
              onPress={() => setFilterMode(t.k)}
            >
              <Text style={[styles.tabText, filterMode === t.k && styles.tabTextActive]}>{t.l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#7C3AED" style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          key={`cols_${gridColumns}`}
          numColumns={gridColumns}
          data={filtered}
          keyExtractor={(item) => item.clientKey}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 12, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadSheetData(true)} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Nenhum cliente encontrado neste filtro.</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  summaryBar: {
    backgroundColor: '#2E1065',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  projTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  projSub: { color: '#DDD6FE', fontSize: 12, fontWeight: '600', marginTop: 2 },
  switchBtn: { backgroundColor: '#0D9488', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  switchBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  filterBar: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 8
  },
  searchInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A'
  },
  tabRow: { flexDirection: 'row', gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 7, borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#7C3AED' },
  tabText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  tabTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderLeftWidth: 5,
    elevation: 1
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  clientTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  clientSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeReady: { backgroundColor: '#EDE9FE' },
  badgeBlocked: { backgroundColor: '#FEE2E2' },
  badgeDone: { backgroundColor: '#DCFCE7' },
  badgeText: { fontSize: 10, fontWeight: '900' },
  badgeTextReady: { color: '#5B21B6' },
  badgeTextBlocked: { color: '#B91C1C' },
  badgeTextDone: { color: '#166534' },
  volSummary: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 8 },
  blockBox: {
    marginTop: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 8
  },
  blockText: { fontSize: 11, fontWeight: '700', color: '#991B1B' },
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 60, fontSize: 15 }
});
