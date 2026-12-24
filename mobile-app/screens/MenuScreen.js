import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, Alert, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useResponsive } from '../hooks/useResponsive';
import { getAuthContext } from '../services/warehouseApi';
import { getOfflineQueue, flushOfflineQueue } from '../services/offlineQueue';

export default function MenuScreen({ navigation }) {
  const { isTablet } = useResponsive();
  const [userInfo, setUserInfo] = useState({ userName: '', role: '' });
  const [offlineCount, setOfflineCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);

  const loadHeaderState = useCallback(async () => {
    const auth = await getAuthContext();
    setUserInfo({ userName: auth.userName, role: auth.role });
    const q = await getOfflineQueue();
    setOfflineCount(q.length);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHeaderState();
    }, [loadHeaderState])
  );

  useEffect(() => {
    loadHeaderState();
  }, [loadHeaderState]);

  const handleFlushOffline = async () => {
    setSyncingOffline(true);
    try {
      const res = await flushOfflineQueue();
      setOfflineCount(res.remaining);
      Alert.alert(
        'Sincronização Offline',
        res.remaining === 0
          ? `✅ ${res.synced} operação(ões) sincronizada(s) com sucesso!`
          : `Sincronizadas: ${res.synced} • Ainda pendentes: ${res.remaining}`
      );
    } catch (err) {
      Alert.alert('Erro', err.message);
    } finally {
      setSyncingOffline(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert('Terminar Sessão', 'Tem a certeza que deseja sair?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem('pb_token');
          await AsyncStorage.removeItem('pb_user');
          navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        }
      }
    ]);
  };

  const cards = [
    {
      key: 'discharge',
      icon: '📥',
      color: '#0D9488',
      bg: '#CCFBF1',
      title: 'Descarga Física',
      desc: 'Conferir volumes recebidos, faltas, avarias e data de descarga do contentor',
      onPress: () => navigation.navigate('WarehouseProjects', { mode: 'discharge' })
    },
    {
      key: 'pickup',
      icon: '📤',
      color: '#7C3AED',
      bg: '#EDE9FE',
      title: 'Saída / Levantamento',
      desc: 'Confirmar entregas (bloqueio financeiro), tirar fotos e recolher assinatura digital',
      onPress: () => navigation.navigate('WarehouseProjects', { mode: 'pickup' })
    },
    {
      key: 'upload',
      icon: '📄',
      color: '#2563EB',
      bg: '#DBEAFE',
      title: 'Extractos Bancários',
      desc: 'Fazer upload e reconciliar pagamentos bancários',
      onPress: () => navigation.navigate('Upload')
    }
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={[styles.scrollContent, isTablet && styles.scrollContentTablet]}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>BILLCHECK ARMAZÉM</Text>
            <Text style={styles.title}>Olá, {userInfo.userName || 'Equipa'}</Text>
            <Text style={styles.subtitle}>
              Perfil: {userInfo.role || 'USER'} • {isTablet ? 'Modo Tablet' : 'Modo Celular'}
            </Text>
          </View>
          <TouchableOpacity style={styles.logoutPill} onPress={handleLogout}>
            <Text style={styles.logoutPillText}>Sair</Text>
          </TouchableOpacity>
        </View>

        {offlineCount > 0 && (
          <TouchableOpacity
            style={styles.offlineBanner}
            onPress={handleFlushOffline}
            disabled={syncingOffline}
          >
            <Text style={styles.offlineTitle}>
              📡 {offlineCount} registo(s) guardado(s) offline
            </Text>
            <Text style={styles.offlineSub}>
              {syncingOffline ? 'A sincronizar com o servidor...' : 'Toque aqui para enviar agora'}
            </Text>
          </TouchableOpacity>
        )}

        <View style={[styles.grid, isTablet && styles.gridTablet]}>
          {cards.map(c => (
            <TouchableOpacity
              key={c.key}
              style={[
                styles.menuCard,
                isTablet && styles.menuCardTablet,
                { borderLeftColor: c.color }
              ]}
              onPress={c.onPress}
              activeOpacity={0.85}
            >
              <View style={[styles.iconBox, { backgroundColor: c.bg }]}>
                <Text style={styles.iconText}>{c.icon}</Text>
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>{c.title}</Text>
                <Text style={styles.menuDesc}>{c.desc}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9'
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40
  },
  scrollContentTablet: {
    maxWidth: 960,
    alignSelf: 'center',
    width: '100%',
    padding: 32
  },
  header: {
    marginTop: 12,
    marginBottom: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start'
  },
  brand: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: '#0D9488'
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2
  },
  logoutPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA'
  },
  logoutPillText: {
    color: '#B91C1C',
    fontWeight: '800',
    fontSize: 13
  },
  offlineBanner: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20
  },
  offlineTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E'
  },
  offlineSub: {
    fontSize: 12,
    color: '#B45309',
    marginTop: 2
  },
  grid: {
    gap: 16
  },
  gridTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap'
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    borderLeftWidth: 6
  },
  menuCardTablet: {
    width: '48.5%'
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16
  },
  iconText: {
    fontSize: 26
  },
  menuTextContainer: {
    flex: 1
  },
  menuTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A'
  },
  menuDesc: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 18
  }
});
