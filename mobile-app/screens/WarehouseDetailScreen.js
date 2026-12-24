import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Image, Alert,
  ActivityIndicator, SafeAreaView, ScrollView, TextInput, Modal
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import SignaturePad, { saveSignatureSvgToFile } from '../components/SignaturePad';
import { useResponsive } from '../hooks/useResponsive';
import {
  ensureClientDriveFolder,
  uploadFileToDrive,
  listClientDriveImages,
  syncWarehouseUpdatesToBackend,
  syncAuditCollectionsFromMobile,
  getColumnLetter,
  formatLocalYMD
} from '../services/warehouseApi';

export default function WarehouseDetailScreen({ route, navigation }) {
  const { project, client, cols, rawValues, rawNotes, sheetMeta } = route.params;
  const { isTablet } = useResponsive();

  const [selectedRows, setSelectedRows] = useState(() => {
    const initial = {};
    (client.items || []).forEach(it => {
      if (!it.isDelivered) initial[it.rowNumber] = true;
    });
    return initial;
  });

  const [receiverName, setReceiverName] = useState(client.name || '');
  const [receiverId, setReceiverId] = useState('');
  const [receiverPhone, setReceiverPhone] = useState(client.phone || '');
  const [photos, setPhotos] = useState([]);
  const [drivePhotos, setDrivePhotos] = useState([]);
  const [previewUri, setPreviewUri] = useState(null);
  const [signatureData, setSignatureData] = useState({ strokes: [], hasSignature: false, width: 400, height: 200 });
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const rootFolderId = project.folderId || project.folder_id || '';
    if (!rootFolderId) return;
    listClientDriveImages(rootFolderId, client.no, client.name, client.idCode).then(setDrivePhotos);
  }, [project, client]);

  const isCleared = client.paymentCheck?.isCleared === true;
  const isBlocked = !isCleared && !client.allDelivered;

  const toggleRow = (rowNumber) => {
    setSelectedRows(prev => ({ ...prev, [rowNumber]: !prev[rowNumber] }));
  };

  const selectedItems = (client.items || []).filter(it => !it.isDelivered && selectedRows[it.rowNumber]);
  const selectedTotalVol = selectedItems.reduce((s, it) => s + (it.vol || 0), 0);

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permissão recusada', 'Ative o acesso à câmara para tirar a foto da entrega.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: false, quality: 0.5 });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setPhotos(prev => [...prev, result.assets[0].uri]);
    }
  };

  const removePhoto = (index) => {
    setPhotos(prev => prev.filter((_, idx) => idx !== index));
  };

  const confirmDelivery = async () => {
    // BLOQUEIO RÍGIDO: nunca permite confirmar saída se houver pagamento pendente
    if (isBlocked) {
      Alert.alert(
        '⛔ Saída Bloqueada',
        `Este cliente tem pendências financeiras:\n\n• ${client.paymentCheck.pendingReasons.join('\n• ')}\n\nRegularize no escritório antes de entregar a mercadoria.`
      );
      return;
    }

    if (selectedItems.length === 0) {
      Alert.alert('Atenção', 'Selecione pelo menos uma REF/carga para entregar.');
      return;
    }
    if (!receiverName.trim()) {
      Alert.alert('Atenção', 'Informe o nome completo de quem está a levantar a mercadoria.');
      return;
    }
    if (photos.length === 0) {
      Alert.alert('Atenção', 'Tire pelo menos uma foto da mercadoria no ato da entrega.');
      return;
    }
    if (!signatureData.hasSignature) {
      Alert.alert('Atenção', 'Recolha a assinatura digital do receptor antes de confirmar a saída.');
      return;
    }

    try {
      setLoading(true);

      // 1. Pasta do cliente no Google Drive
      const rootFolderId = project.folderId || project.folder_id || '';
      const clientFolderId = await ensureClientDriveFolder(rootFolderId, client.no, client.name, client.idCode);

      // 2. Upload das fotos da entrega
      const uploadedUrls = [];
      for (let i = 0; i < photos.length; i++) {
        const uri = photos[i];
        const ext = (uri.split('.').pop() || 'jpg').toLowerCase();
        const fileName = `SAIDA_${client.idCode || client.no}_${Date.now()}_${i + 1}.${ext}`;
        const up = await uploadFileToDrive(uri, fileName, `image/${ext === 'png' ? 'png' : 'jpeg'}`, clientFolderId);
        uploadedUrls.push(up.url);
      }

      // 3. Gerar e enviar ficheiro SVG da assinatura digital para o Drive
      const { fileUri: sigUri, fileName: sigFileName } = await saveSignatureSvgToFile(
        signatureData.strokes,
        signatureData.width,
        signatureData.height,
        {
          projectName: project.name,
          clientName: client.name,
          idCode: client.idCode,
          receiverName: receiverName.trim(),
          receiverId: receiverId.trim()
        }
      );
      const sigUp = await uploadFileToDrive(sigUri, sigFileName, 'image/svg+xml', clientFolderId);
      uploadedUrls.push(sigUp.url);

      const allUrlsTxt = uploadedUrls.join(' , ');
      const todayYmd = formatLocalYMD();
      const deliveryObs = `Levantado ${todayYmd} por ${receiverName.trim()}${receiverId.trim() ? ` (BI: ${receiverId.trim()})` : ''}`;

      // 4. Atualizar Google Sheets + PocketBase + Tempo Real (SSE)
      const updatedMatrix = rawValues.map(r => [...r]);
      const batchUpdates = [];

      const deliverCol = cols.deliver;
      const deliveredStatusCol = cols.deliveredStatus;
      const photoCol = cols.photo;
      const obsCol = cols.obs;

      for (const item of selectedItems) {
        if (deliverCol !== -1) {
          while (updatedMatrix[item.rowIndex].length <= deliverCol) updatedMatrix[item.rowIndex].push('');
          updatedMatrix[item.rowIndex][deliverCol] = String(item.vol);
          batchUpdates.push({
            range: `'${sheetMeta.sheetTitle}'!${getColumnLetter(deliverCol)}${item.rowNumber}`,
            values: [[String(item.vol)]]
          });
        }
        if (deliveredStatusCol !== -1) {
          while (updatedMatrix[item.rowIndex].length <= deliveredStatusCol) updatedMatrix[item.rowIndex].push('');
          updatedMatrix[item.rowIndex][deliveredStatusCol] = 'ENTREGUE';
          batchUpdates.push({
            range: `'${sheetMeta.sheetTitle}'!${getColumnLetter(deliveredStatusCol)}${item.rowNumber}`,
            values: [['ENTREGUE']]
          });
        }
        if (photoCol !== -1) {
          while (updatedMatrix[item.rowIndex].length <= photoCol) updatedMatrix[item.rowIndex].push('');
          updatedMatrix[item.rowIndex][photoCol] = allUrlsTxt;
          batchUpdates.push({
            range: `'${sheetMeta.sheetTitle}'!${getColumnLetter(photoCol)}${item.rowNumber}`,
            values: [[allUrlsTxt]]
          });
        }
        if (obsCol !== -1) {
          while (updatedMatrix[item.rowIndex].length <= obsCol) updatedMatrix[item.rowIndex].push('');
          const prevObs = String(updatedMatrix[item.rowIndex][obsCol] || '').trim();
          const mergedObs = prevObs ? `${prevObs} | ${deliveryObs}` : deliveryObs;
          updatedMatrix[item.rowIndex][obsCol] = mergedObs;
          batchUpdates.push({
            range: `'${sheetMeta.sheetTitle}'!${getColumnLetter(obsCol)}${item.rowNumber}`,
            values: [[mergedObs]]
          });
        }
      }

      await syncWarehouseUpdatesToBackend({
        project,
        sheetTitle: sheetMeta.sheetTitle,
        range: sheetMeta.range,
        batchUpdates,
        updatedValues: updatedMatrix,
        notes: rawNotes,
        eventType: 'WAREHOUSE_DELIVERY',
        eventPayload: {
          clientNo: client.no,
          clientName: client.name,
          idCode: client.idCode,
          deliveredRefs: selectedItems.length,
          deliveredVol: selectedTotalVol,
          receiverName: receiverName.trim(),
          receiverId: receiverId.trim(),
          signatureUrl: sigUp.url
        }
      });

      // Se todas as REFs do cliente ficaram entregues, marcar FORA DO ARMAZÉM na Auditoria
      const remainingUndelivered = (client.items || []).filter(
        it => !it.isDelivered && !selectedRows[it.rowNumber]
      );
      if (remainingUndelivered.length === 0) {
        await syncAuditCollectionsFromMobile(project, client, { status: 'FORA DO ARMAZÉM' });
      }

      Alert.alert(
        '✅ Saída Confirmada!',
        `${selectedItems.length} REF(s) (${selectedTotalVol} VOL) entregue(s) a ${receiverName.trim()}.\nFotos e assinatura digital guardadas no Drive!`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      Alert.alert('Erro ao confirmar saída', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        scrollEnabled={scrollEnabled}
        contentContainerStyle={[styles.scrollContent, isTablet && styles.scrollContentTablet]}
      >
        {/* Resumo do Cliente */}
        <View style={styles.headerCard}>
          <Text style={styles.projLabel}>Contentor {project.name}</Text>
          <Text style={styles.clientName}>#{client.no} • {client.name}</Text>
          <Text style={styles.clientMeta}>
            ID: {client.idCode}{client.phone ? ` • 📞 ${client.phone}` : ''} • Total: {client.totalVol} VOL
          </Text>

          {/* Semáforo de Bloqueio Rígido */}
          {client.allDelivered ? (
            <View style={[styles.semaphore, styles.semDone]}>
              <Text style={styles.semTitleDone}>✅ MERCADORIA JÁ ENTREGUE</Text>
            </View>
          ) : isCleared ? (
            <View style={[styles.semaphore, styles.semOk]}>
              <Text style={styles.semTitleOk}>🟢 LIBERADO PARA LEVANTAMENTO</Text>
              <Text style={styles.semSubOk}>Duty, Frete e Armazenagem regularizados.</Text>
            </View>
          ) : (
            <View style={[styles.semaphore, styles.semBlocked]}>
              <Text style={styles.semTitleBlocked}>🔴 SAÍDA BLOQUEADA (BLOQUEIO RÍGIDO)</Text>
              {client.paymentCheck.pendingReasons.map((reason, idx) => (
                <Text key={idx} style={styles.semSubBlocked}>• {reason}</Text>
              ))}
            </View>
          )}
        </View>

        {/* Seleção Total ou Parcial das REFs */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            📦 Cargas / REFs ({selectedItems.length} selecionada(s) • {selectedTotalVol} VOL)
          </Text>
          {(client.items || []).map(it => {
            const checked = Boolean(selectedRows[it.rowNumber]);
            return (
              <TouchableOpacity
                key={it.rowNumber}
                style={[
                  styles.refRow,
                  it.isDelivered && styles.refRowDone,
                  !it.isDelivered && checked && styles.refRowSelected
                ]}
                onPress={() => !it.isDelivered && toggleRow(it.rowNumber)}
                disabled={it.isDelivered || isBlocked}
              >
                <View style={[styles.checkbox, (it.isDelivered || checked) && styles.checkboxChecked]}>
                  <Text style={styles.checkboxMark}>{it.isDelivered || checked ? '✓' : ''}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.refCode}>{it.ref} — {it.vol} VOL</Text>
                  <Text style={styles.refCargo}>{it.cargo}</Text>
                </View>
                {it.isDelivered && <Text style={styles.doneTag}>ENTREGUE</Text>}
              </TouchableOpacity>
            );
          })}
        </View>

        {!client.allDelivered && !isBlocked && (
          <>
            {/* Dados de Quem Levanta */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>🪪 Dados de Quem Levanta</Text>
              <Text style={styles.inputLabel}>Nome Completo do Receptor *</Text>
              <TextInput
                style={styles.input}
                value={receiverName}
                onChangeText={setReceiverName}
                placeholder="Nome de quem está a levantar..."
              />
              <View style={isTablet ? styles.twoCols : null}>
                <View style={isTablet ? { flex: 1 } : null}>
                  <Text style={styles.inputLabel}>Nº de BI / Documento</Text>
                  <TextInput
                    style={styles.input}
                    value={receiverId}
                    onChangeText={setReceiverId}
                    placeholder="Ex: 110100123456B"
                  />
                </View>
                <View style={isTablet ? { flex: 1 } : null}>
                  <Text style={styles.inputLabel}>Telefone</Text>
                  <TextInput
                    style={styles.input}
                    value={receiverPhone}
                    onChangeText={setReceiverPhone}
                    placeholder="Ex: 84xxxxxxx"
                    keyboardType="phone-pad"
                  />
                </View>
              </View>
            </View>

            {/* Fotos da Entrega */}
            <View style={styles.sectionCard}>
              <View style={styles.photoHeader}>
                <Text style={styles.sectionTitle}>📷 Fotos da Carga ({photos.length})</Text>
                <TouchableOpacity style={styles.camBtn} onPress={takePhoto}>
                  <Text style={styles.camBtnText}>+ Tirar Foto</Text>
                </TouchableOpacity>
              </View>

              {photos.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                  {photos.map((uri, idx) => (
                    <View key={idx} style={styles.thumbWrap}>
                      <TouchableOpacity onPress={() => setPreviewUri(uri)}>
                        <Image source={{ uri }} style={styles.thumb} />
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.thumbDel} onPress={() => removePhoto(idx)}>
                        <Text style={styles.thumbDelText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* Assinatura Digital */}
            <View style={styles.sectionCard}>
              <SignaturePad
                height={isTablet ? 220 : 185}
                onChange={setSignatureData}
                onDrawingStateChange={(drawing) => setScrollEnabled(!drawing)}
              />
            </View>

            {/* Botão Confirmar Saída */}
            <TouchableOpacity
              style={[styles.confirmBtn, loading && { opacity: 0.6 }]}
              onPress={confirmDelivery}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmBtnText}>
                  ✅ CONFIRMAR SAÍDA ({selectedTotalVol} VOL)
                </Text>
              )}
            </TouchableOpacity>
          </>
        )}
        {/* Fotos já guardadas no Drive do Cliente */}
        {drivePhotos.length > 0 && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>🖼️ Fotos Guardadas no Drive ({drivePhotos.length}) — toque para ampliar</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {drivePhotos.map(img => (
                <TouchableOpacity key={img.id} onPress={() => setPreviewUri(img.uri)} style={styles.thumbWrap}>
                  <Image source={{ uri: img.uri }} style={styles.thumb} resizeMode="cover" />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </ScrollView>

      <Modal visible={Boolean(previewUri)} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setPreviewUri(null)}>
            <Text style={styles.modalCloseText}>✕ Fechar</Text>
          </TouchableOpacity>
          {previewUri && (
            <Image source={{ uri: previewUri }} style={styles.modalFullImg} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  scrollContent: { padding: 14, paddingBottom: 48 },
  scrollContentTablet: { maxWidth: 880, alignSelf: 'center', width: '100%', padding: 24 },
  headerCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 14, elevation: 1 },
  projLabel: { fontSize: 11, fontWeight: '900', color: '#7C3AED', textTransform: 'uppercase' },
  clientName: { fontSize: 20, fontWeight: '900', color: '#0F172A', marginTop: 2 },
  clientMeta: { fontSize: 13, color: '#475569', marginTop: 4 },
  semaphore: { marginTop: 12, borderRadius: 12, padding: 12, borderWidth: 1 },
  semOk: { backgroundColor: '#ECFDF5', borderColor: '#10B981' },
  semDone: { backgroundColor: '#DCFCE7', borderColor: '#16A34A' },
  semBlocked: { backgroundColor: '#FEF2F2', borderColor: '#EF4444' },
  semTitleOk: { fontSize: 13, fontWeight: '900', color: '#065F46' },
  semSubOk: { fontSize: 12, color: '#047857', marginTop: 2 },
  semTitleDone: { fontSize: 13, fontWeight: '900', color: '#166534' },
  semTitleBlocked: { fontSize: 13, fontWeight: '900', color: '#991B1B', marginBottom: 4 },
  semSubBlocked: { fontSize: 12, fontWeight: '700', color: '#B91C1C', marginTop: 2 },
  sectionCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 14, elevation: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '900', color: '#0F172A', marginBottom: 10 },
  refRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10,
    borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 8
  },
  refRowSelected: { backgroundColor: '#F5F3FF', borderColor: '#7C3AED' },
  refRowDone: { backgroundColor: '#F8FAFC', opacity: 0.65 },
  checkbox: {
    width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#CBD5E1',
    justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF'
  },
  checkboxChecked: { backgroundColor: '#7C3AED', borderColor: '#7C3AED' },
  checkboxMark: { color: '#FFFFFF', fontWeight: '900', fontSize: 13 },
  refCode: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  refCargo: { fontSize: 12, color: '#475569', marginTop: 1 },
  doneTag: { fontSize: 10, fontWeight: '900', color: '#166534', backgroundColor: '#DCFCE7', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  twoCols: { flexDirection: 'row', gap: 12 },
  inputLabel: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 4, textTransform: 'uppercase' },
  input: {
    backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#0F172A', marginBottom: 10
  },
  photoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  camBtn: { backgroundColor: '#0F172A', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  camBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  thumbWrap: { marginRight: 10, position: 'relative' },
  thumb: { width: 96, height: 96, borderRadius: 10, backgroundColor: '#E2E8F0' },
  thumbDel: {
    position: 'absolute', top: 4, right: 4, width: 22, height: 22,
    borderRadius: 11, backgroundColor: 'rgba(15,23,42,0.8)', justifyContent: 'center', alignItems: 'center'
  },
  thumbDelText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  confirmBtn: {
    backgroundColor: '#7C3AED', paddingVertical: 18, borderRadius: 14,
    alignItems: 'center', elevation: 3
  },
  confirmBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', letterSpacing: 0.5 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.92)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalCloseBtn: { position: 'absolute', top: 44, right: 20, zIndex: 10, backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  modalCloseText: { color: '#0F172A', fontWeight: '900', fontSize: 13 },
  modalFullImg: { width: '100%', height: '80%' }
});
