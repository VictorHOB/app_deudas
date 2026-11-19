import { useState } from 'react';
import { View } from 'react-native';

import { moneyModes } from '@/constants/general-preview';
import { semanticPalette, type ReviewColors } from '@/constants/palettes';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { FinancialCard } from './financial-card';

export function MiDinero({ colors }: { colors?: ReviewColors }) {
  const scheme = useColorScheme();
  const palette = colors ?? semanticPalette[scheme === 'dark' ? 'dark' : 'light'];
  const [mode, setMode] = useState('actual');

  return (
    <View style={{ width: '100%', maxWidth: 480 }}>
      <FinancialCard title="Mi dinero" modes={moneyModes} mode={mode} colors={palette} onModeChange={setMode} />
    </View>
  );
}
