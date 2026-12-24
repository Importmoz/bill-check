import { useWindowDimensions } from 'react-native';

/**
 * Hook responsivo para adaptar automaticamente o App entre Celular e Tablet (vertical ou horizontal).
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 768;
  const isLandscape = width > height;
  const gridColumns = width >= 1024 ? 3 : width >= 768 ? 2 : 1;

  return {
    width,
    height,
    isTablet,
    isLandscape,
    gridColumns,
    useSplitView: isTablet
  };
}
