import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, FlatList, ScrollView,
  ActivityIndicator, Alert, SafeAreaView, TextInput, Image, Modal
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useResponsive } from '../hooks/useResponsive';
import {
  readProjectSheet,
  parseWarehouseSheet,
  saveProjectDischargeDate,
  syncWarehouseUpdatesToBackend,
  ensureClientDriveFolder,
  uploadFileToDrive,
  listClientDriveImages,
  syncAuditCollectionsFromMobile,
  getColumnLetter,
  formatLocalYMD,
  formatDisplayDate
} from '../services/warehouseApi';
import { enqueueOfflineOperation } from '../services/offlineQueue';

export default function WarehouseDischargeScreen({ route, navigation }) {
  const { project: initialProject } = route.params;
  const { useSplitView } = useResponsive();

  const [project, setProject] = useState(initialProject);
  const [rawValues, setRawValues] = useState([]);
  const [rawNotes, setRawNotes] = useState([]);
  const [sheetMeta, setSheetMeta] = useState({ range: 'Sheet1!A1:AZ1000', sheetTitle: 'Sheet1' });
  const [parsed, setParsed] = useState({ clients: [], cols: {}, stats: { totalClients: 0, dischargedClients: 0, totalVol: 0, totalDischarged: 0, totalMissing: 0 } });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // ALL | PENDING | DONE | MISSING
  const [selectedClientKey, setSelectedClientKey] = useState(null);
  const [draftQtyByRow, setDraftQtyByRow] = useState({});
  const [draftObsByRow, setDraftObsByRow] = useState({});
  const [drivePhotosByClient, setDrivePhotosByClient] = useState({});
  const [previewPhotoUri, setPreviewPhotoUri] = useState(null);

  const loadClientPhotos = useCallback(async (client) => {
    if (!client || !project.folderId) return;
    const imgs = await listClientDriveImages(project.folderId, client.no, client.name, client.idCode);
    setDrivePhotosByClient(prev => ({ ...prev, [client.clientKey]: imgs }));
  }, [project.folderId]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const sheet = await readProjectSheet(project);
      setRawValues(sheet.values);
      setRawNotes(sheet.notes || []);
      setSheetMeta({ range: sheet.range, sheetTitle: sheet.sheetTitle });
      const p = parseWarehouseSheet(sheet.values, project);
      setParsed(p);
      if (useSplitView && !selectedClientKey && p.clients.length > 0) {
        setSelectedClientKey(p.clients[0].clientKey);
      }
    } catch (err) {
      Alert.alert('Erro', err.message);
    } finally {
      setLoading(false);
    }
  }, [project, useSplitView]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStartDischargeToday = async () => {
    const today = formatLocalYMD();
    try {
      setSaving(true);
      await saveProjectDischargeDate(project.id, today);
      setProject(prev => ({ ...prev, dischargeDate: today }));
      Alert.alert('Descarga Iniciada', `Data de descarga registada: ${formatDisplayDate(today)}`);
    } catch (err) {
      Alert.alert('Erro', err.message);
    } finally {
      setSaving(false);
    }
  };

  const getEffectiveQty = (item) => {
    if (draftQtyByRow[item.rowNumber] !== undefined) return draftQtyByRow[item.rowNumber];
    if (item.dischargedQty !== null) return item.dischargedQty;
    return item.vol;
  };

  const setRowQty = (rowNumber, qty) => {
    const clean = Math.max(0, Number(qty) || 0);
    setDraftQtyByRow(prev => ({ ...prev, [rowNumber]: clean }));
  };

  const takeDamagePhoto = async (client) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permissão recusada', 'Ative a câmara para fotografar avarias ou faltas.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.5 });
    if (result.canceled || !result.assets?.[0]?.uri) return;

    try {
      setSaving(true);
      const folderId = await ensureClientDriveFolder(project.folderId, client.no, client.name, client.idCode);
      const fileName = `AVARIA_DESCARGA_${client.idCode || client.no}_${Date.now()}.jpg`;
      await uploadFileToDrive(result.assets[0].uri, fileName, 'image/jpeg', folderId);
      await loadClientPhotos(client);
      Alert.alert('✅ Foto guardada', 'Foto da avaria/falta enviada para a pasta do cliente no Drive.');
    } catch (err) {
      Alert.alert('Erro no upload', err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveClientDischarge = async (client, markAllOk = false) => {
    const dischCol = parsed.cols.discharge;
    const obsCol = parsed.cols.obs;

    if (dischCol === -1) {
      Alert.alert(
        'Coluna DISCHARGE não encontrada',
        'Esta folha Google ainda não tem a coluna DISCHARGE/DESCARGA. Adicione a coluna no sistema web primeiro.'
      );
      return;
    }

    const updatedMatrix = rawValues.map(r => [...r]);
    const batchUpdates = [];
    const dischLetter = getColumnLetter(dischCol);
    const obsLetter = obsCol !== -1 ? getColumnLetter(obsCol) : null;

    let sumReceived = 0;
    let sumExpected = 0;

    for (const item of client.items) {
      const qtyVal = markAllOk ? item.vol : getEffectiveQty(item);
      const obsVal = draftObsByRow[item.rowNumber] !== undefined ? draftObsByRow[item.rowNumber] : (item.obs || '');
      sumReceived += qtyVal;
      sumExpected += item.vol;

      while (updatedMatrix[item.rowIndex].length <= dischCol) updatedMatrix[item.rowIndex].push('');
      updatedMatrix[item.rowIndex][dischCol] = String(qtyVal);

      batchUpdates.push({
        range: `'${sheetMeta.sheetTitle}'!${dischLetter}${item.rowNumber}`,
        values: [[String(qtyVal)]]
      });

      if (obsLetter && obsVal.trim()) {
        while (updatedMatrix[item.rowIndex].length <= obsCol) updatedMatrix[item.rowIndex].push('');
        updatedMatrix[item.rowIndex][obsCol] = obsVal.trim();
        batchUpdates.push({
          range: `'${sheetMeta.sheetTitle}'!${obsLetter}${item.rowNumber}`,
          values: [[obsVal.trim()]]
        });
      }
    }

    const syncPayload = {
      project,
      sheetTitle: sheetMeta.sheetTitle,
      range: sheetMeta.range,
      batchUpdates,
      updatedValues: updatedMatrix,
      notes: rawNotes,
      eventType: 'WAREHOUSE_DISCHARGE',
      eventPayload: {
        clientNo: client.no,
        clientName: client.name,
        idCode: client.idCode,
        received: sumReceived,
        expected: sumExpected
      }
    };

    try {
      setSaving(true);
      await syncWarehouseUpdatesToBackend(syncPayload);
      await syncAuditCollectionsFromMobile(project, client, {
        qty2: sumReceived,
        missing: Math.max(0, sumExpected - sumReceived)
      });

      setRawValues(updatedMatrix);
      setParsed(parseWarehouseSheet(updatedMatrix, project));
      Alert.alert(
        '✅ Descarga Registada',
        `${client.name}: ${sumReceived} / ${sumExpected} volume(s) conferido(s).`
      );
    } catch (err) {
      // Sem internet dentro do contentor -> guardar na fila offline!
      const count = await enqueueOfflineOperation({
        kind: 'DISCHARGE',
        label: `${project.name} - ${client.name}`,
        payload: syncPayload
      });
      setRawValues(updatedMatrix);
      setParsed(parseWarehouseSheet(updatedMatrix, project));
      Alert.alert(
        '📡 Guardado Offline',
        `Sem sinal de rede. Conferência de ${client.name} guardada na fila offline (${count} pendente). Sincronize quando voltar a ter Wi-Fi.`
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredClients = parsed.clients.filter(c => {
    if (filterMode === 'PENDING' && c.allDischarged) return false;
    if (filterMode === 'DONE' && !c.allDischarged) return false;
    if (filterMode === 'MISSING' && !c.hasMissing) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hitRef = c.items.some(it => it.ref.toLowerCase().includes(q) || it.cargo.toLowerCase().includes(q));
      return (
        c.name.toLowerCase().includes(q) ||
        c.idCode.toLowerCase().includes(q) ||
        c.no.toLowerCase().includes(q) ||
        hitRef
      );
    }
    return true;
  });

  const selectedClient = parsed.clients.find(c => c.clientKey === selectedClientKey) || null;

  const renderClientDetailPanel = (client) => {
    if (!client) {
      return (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyPanelText}>Selecione um cliente à esquerda para conferir a descarga.</Text>
        </View>
      );
    }

    return (
      <ScrollView style={styles.detailScroll} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={styles.detailHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailTitle}>#{client.no} • {client.name}</Text>
            <Text style={styles.detailSub}>
              ID: {client.idCode} • {client.items.length} REF(s) • Total esperado: {client.totalVol} VOL
            </Text>
          </View>
          <TouchableOpacity
            style={styles.quickOkBtn}
            onPress={() => saveClientDischarge(client, true)}
            disabled={saving}
          >
            <Text style={styles.quickOkBtnText}>✅ Tudo OK ({client.totalVol})</Text>
          </TouchableOpacity>
        </View>

        {client.items.map(item => {
          const qty = getEffectiveQty(item);
          const isMissing = qty < item.vol;
          return (
            <View key={item.rowNumber} style={[styles.refCard, isMissing && styles.refCardMissing]}>
              <View style={styles.refTop}>
                <Text style={styles.refCode}>{item.ref}</Text>
                <Text style={styles.refVol}>Esperado: {item.vol} VOL</Text>
              </View>
              <Text style={styles.refCargo}>{item.cargo}</Text>

              <View style={styles.stepperRow}>
                <Text style={styles.stepperLabel}>Qtd Recebida:</Text>
                <View style={styles.stepperControls}>
                  <TouchableOpacity style={styles.stepBtn} onPress={() => setRowQty(item.rowNumber, qty - 1)}>
                    <Text style={styles.stepBtnText}>−</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={styles.stepInput}
                    keyboardType="numeric"
                    value={String(qty)}
                    onChangeText={(v) => setRowQty(item.rowNumber, parseInt(v, 10) || 0)}
                  />
                  <TouchableOpacity style={styles.stepBtn} onPress={() => setRowQty(item.rowNumber, qty + 1)}>
                    <Text style={styles.stepBtnText}>+</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.matchBtn} onPress={() => setRowQty(item.rowNumber, item.vol)}>
                    <Text style={styles.matchBtnText}>OK</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {isMissing && (
                <Text style={styles.missingWarn}>⚠️ Falta de {item.vol - qty} volume(s)</Text>
              )}

              <TextInput
                style={styles.obsInput}
                placeholder="Observação / avaria (opcional)..."
                value={draftObsByRow[item.rowNumber] !== undefined ? draftObsByRow[item.rowNumber] : (item.obs || '')}
                onChangeText={(txt) => setDraftObsByRow(prev => ({ ...prev, [item.rowNumber]: txt }))}
                placeholderTextColor="#94A3B8"
              />
            </View>
          );
        })}

        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.photoBtn} onPress={() => takeDamagePhoto(client)} disabled={saving}>
            <Text style={styles.photoBtnText}>📷 Foto Avaria/Falta</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveBtn} onPress={() => saveClientDischarge(client, false)} disabled={saving}>
            {saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>💾 Gravar Conferência</Text>}
          </TouchableOpacity>
        </View>

        {(drivePhotosByClient[client.clientKey] || []).length > 0 && (
          <View style={styles.drivePhotosBox}>
            <Text style={styles.drivePhotosTitle}>
              🖼️ Fotos no Drive ({drivePhotosByClient[client.clientKey].length}) — toque para ampliar
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {drivePhotosByClient[client.clientKey].map(img => (
                <TouchableOpacity key={img.id} onPress={() => setPreviewPhotoUri(img.uri)} style={styles.driveThumbWrap}>
                  <Image source={{ uri: img.uri }} style={styles.driveThumb} resizeMode="cover" />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </ScrollView>
    );
  };

  const renderClientItem = ({ item }) => {
    const isSelected = selectedClientKey === item.clientKey;
    return (
      <View>
        <TouchableOpacity
          style={[
            styles.clientRow,
            isSelected && styles.clientRowSelected,
            item.hasMissing ? styles.borderMissing : item.allDischarged ? styles.borderDone : styles.borderPending
          ]}
          onPress={() => {
            const nextKey = isSelected && !useSplitView ? null : item.clientKey;
            setSelectedClientKey(nextKey);
            if (nextKey) loadClientPhotos(item);
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.clientName}>#{item.no} {item.name}</Text>
            <Text style={styles.clientMeta}>
              ID: {item.idCode} • {item.items.length} REF(s) • {item.totalVol} VOL
            </Text>
          </View>
          <View style={[
            styles.statusPill,
            item.hasMissing ? styles.pillRed : item.allDischarged ? styles.pillGreen : styles.pillGray
          ]}>
            <Text style={[
              styles.statusPillText,
              item.hasMissing ? styles.pillTextRed : item.allDischarged ? styles.pillTextGreen : styles.pillTextGray
            ]}>
              {item.hasMissing ? `FALTA (${item.totalDischarged}/${item.totalVol})` : item.allDischarged ? `✓ OK (${item.totalDischarged})` : 'PENDENTE'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* No celular, expande o painel de conferência logo abaixo do cliente */}
        {!useSplitView && isSelected && (
          <View style={styles.inlineDetailBox}>
            {renderClientDetailPanel(item)}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Barra de Progresso + Data de Descarga */}
      <View style={styles.summaryBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.projTitle}>Contentor {project.name}</Text>
          <Text style={styles.projStats}>
            {parsed.stats.dischargedClients}/{parsed.stats.totalClients} clientes • {parsed.stats.totalDischarged}/{parsed.stats.totalVol} VOL
            {parsed.stats.totalMissing > 0 ? ` • ⚠️ ${parsed.stats.totalMissing} falta(s)` : ''}
          </Text>
        </View>

        <View style={styles.topBtns}>
          {!project.dischargeDate ? (
            <TouchableOpacity style={styles.startDateBtn} onPress={handleStartDischargeToday} disabled={saving}>
              <Text style={styles.startDateBtnText}>📅 Iniciar Hoje</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.dateBadge}>
              <Text style={styles.dateBadgeText}>📅 {formatDisplayDate(project.dischargeDate)}</Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.switchBtn}
            onPress={() => navigation.replace('WarehouseGuides', { project })}
          >
            <Text style={styles.switchBtnText}>📤 Saídas</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Pesquisa + Filtros */}
      <View style={styles.filterBar}>
        <TextInput
          style={styles.searchInput}
          placeholder="Procurar cliente, ID ou REF/HF2..."
          value={search}
          onChangeText={setSearch}
          placeholderTextColor="#94A3B8"
        />
        <View style={styles.filterTabs}>
          {[
            { k: 'ALL', l: 'Todos' },
            { k: 'PENDING', l: 'Pendentes' },
            { k: 'DONE', l: 'OK' },
            { k: 'MISSING', l: 'Faltas' }
          ].map(f => (
            <TouchableOpacity
              key={f.k}
              style={[styles.fTab, filterMode === f.k && styles.fTabActive]}
              onPress={() => setFilterMode(f.k)}
            >
              <Text style={[styles.fTabText, filterMode === f.k && styles.fTabTextActive]}>{f.l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#0D9488" style={{ marginTop: 60 }} />
      ) : useSplitView ? (
        <View style={styles.splitContainer}>
          <View style={styles.splitLeft}>
            <FlatList
              data={filteredClients}
              keyExtractor={(it) => it.clientKey}
              renderItem={renderClientItem}
              contentContainerStyle={{ padding: 12, paddingBottom: 40 }}
            />
          </View>
          <View style={styles.splitRight}>
            {renderClientDetailPanel(selectedClient)}
          </View>
        </View>
      ) : (
        <FlatList
          data={filteredClients}
          keyExtractor={(it) => it.clientKey}
          renderItem={renderClientItem}
          contentContainerStyle={{ padding: 12, paddingBottom: 40 }}
        />
      )}

      <Modal visible={Boolean(previewPhotoUri)} transparent animationType="fade" onRequestClose={() => setPreviewPhotoUri(null)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setPreviewPhotoUri(null)}>
            <Text style={styles.modalCloseText}>✕ Fechar</Text>
          </TouchableOpacity>
          {previewPhotoUri && (
            <Image source={{ uri: previewPhotoUri }} style={styles.modalFullImg} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  summaryBar: {
    backgroundColor: '#0F172A',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  projTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  projStats: { color: '#94A3B8', fontSize: 12, fontWeight: '600', marginTop: 2 },
  topBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  startDateBtn: { backgroundColor: '#10B981', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  startDateBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  dateBadge: { backgroundColor: '#1E293B', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  dateBadgeText: { color: '#5EEAD4', fontSize: 11, fontWeight: '800' },
  switchBtn: { backgroundColor: '#7C3AED', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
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
  filterTabs: { flexDirection: 'row', gap: 6 },
  fTab: { flex: 1, paddingVertical: 7, borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center' },
  fTabActive: { backgroundColor: '#0D9488' },
  fTabText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  fTabTextActive: { color: '#FFFFFF' },
  splitContainer: { flex: 1, flexDirection: 'row' },
  splitLeft: { width: '42%', borderRightWidth: 1, borderRightColor: '#CBD5E1' },
  splitRight: { flex: 1, backgroundColor: '#F8FAFC' },
  clientRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 5,
    elevation: 1
  },
  clientRowSelected: { backgroundColor: '#F0FDFA', borderColor: '#0D9488', borderWidth: 1 },
  borderPending: { borderLeftColor: '#94A3B8' },
  borderDone: { borderLeftColor: '#10B981' },
  borderMissing: { borderLeftColor: '#EF4444' },
  clientName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  clientMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  pillGreen: { backgroundColor: '#DCFCE7' },
  pillRed: { backgroundColor: '#FEE2E2' },
  pillGray: { backgroundColor: '#F1F5F9' },
  statusPillText: { fontSize: 10, fontWeight: '900' },
  pillTextGreen: { color: '#166534' },
  pillTextRed: { color: '#B91C1C' },
  pillTextGray: { color: '#475569' },
  inlineDetailBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 12,
    overflow: 'hidden'
  },
  detailScroll: { flex: 1 },
  emptyPanel: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  emptyPanelText: { color: '#64748B', fontSize: 15, textAlign: 'center' },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14
  },
  detailTitle: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  detailSub: { fontSize: 12, color: '#475569', marginTop: 2 },
  quickOkBtn: { backgroundColor: '#10B981', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  quickOkBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  refCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  refCardMissing: { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
  refTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  refCode: { fontSize: 13, fontWeight: '900', color: '#0F172A' },
  refVol: { fontSize: 12, fontWeight: '800', color: '#0D9488' },
  refCargo: { fontSize: 13, color: '#334155', marginBottom: 10 },
  stepperRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  stepperLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { width: 34, height: 34, borderRadius: 8, backgroundColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center' },
  stepBtnText: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
  stepInput: {
    width: 54, height: 34, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF', textAlign: 'center', fontWeight: '800', color: '#0F172A'
  },
  matchBtn: { paddingHorizontal: 10, height: 34, borderRadius: 8, backgroundColor: '#DCFCE7', justifyContent: 'center' },
  matchBtnText: { fontSize: 12, fontWeight: '900', color: '#166534' },
  missingWarn: { fontSize: 12, fontWeight: '800', color: '#DC2626', marginBottom: 6 },
  obsInput: {
    backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0',
    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 12, color: '#0F172A'
  },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  photoBtn: { flex: 1, backgroundColor: '#F59E0B', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  photoBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  saveBtn: { flex: 1.4, backgroundColor: '#0D9488', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  saveBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  drivePhotosBox: { marginTop: 14, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  drivePhotosTitle: { fontSize: 12, fontWeight: '800', color: '#334155', marginBottom: 8 },
  driveThumbWrap: { marginRight: 10, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#CBD5E1' },
  driveThumb: { width: 84, height: 84, backgroundColor: '#E2E8F0' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.92)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalCloseBtn: { position: 'absolute', top: 44, right: 20, zIndex: 10, backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  modalCloseText: { color: '#0F172A', fontWeight: '900', fontSize: 13 },
  modalFullImg: { width: '100%', height: '80%' }
});
