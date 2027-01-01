import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  alertText, alertWhen, forecastDate, forecastDayLabel, hourLabel, hoursFor, isClearNight, windLabel,
  type ForecastDay, type ForecastHour, type WeatherAlert,
} from '@parkquest/types';
import { Text } from '@/components/Text';
import { useFormatTemp, useTemperatureUnit } from '@/lib/temperature';
import { useDistanceUnit } from '@/lib/distance';
import { useCardScale } from '@/lib/responsive';
import { STATIC as C, useColors } from '@/lib/palette';

// What's inside Weather on a park's page: NWS alerts, the week, and the day
// you tap hour by hour. The website's is components/park/ParkWeather.tsx.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const CARD_W = 104;
const GAP = 9;
const HOUR_W = 62;

const RED = '#C0453A';
const AMBER = '#B0701A';
/** The section's tag while it's collapsed. */
export function weatherAlertTag(alerts: WeatherAlert[]) {
  if (alerts.length === 0) return null;
  const red = alerts[0].severity === 'Extreme' || alerts[0].severity === 'Severe';
  return {
    label: alerts.length === 1 ? '1 alert' : `${alerts.length} alerts`,
    color: red ? RED : AMBER,
    bg: red ? 'rgba(192,69,58,0.12)' : 'rgba(176,112,26,0.14)',
  };
}

function AlertCard({ alert }: { alert: WeatherAlert }) {
  const [open, setOpen] = useState(false);
  const red = alert.severity === 'Extreme' || alert.severity === 'Severe';
  const when = alertWhen(alert);
  return (
    <View style={[styles.alert, { backgroundColor: red ? 'rgba(192,69,58,0.11)' : 'rgba(176,112,26,0.12)' }]}>
      <TouchableOpacity
        style={styles.alertHead}
        onPress={() => setOpen(o => !o)}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={when ? `${alert.event}, ${when}` : alert.event}
      >
        <Ionicons name="warning-outline" size={19} color={red ? RED : AMBER} />
        <View style={{ flex: 1 }}>
          <Text style={styles.alertTitle}>{alert.event}</Text>
          {when && <Text style={styles.alertWhen}>{when}</Text>}
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.inkMute} />
      </TouchableOpacity>
      {open && (
        <View style={styles.alertBody}>
          <Text style={styles.text}>{alertText(alert.description)}</Text>
          {alert.instruction && <Text style={[styles.text, { color: C.ink, fontWeight: '600' }]}>{alertText(alert.instruction)}</Text>}
          <Text style={styles.small}>{alert.sender}</Text>
        </View>
      )}
    </View>
  );
}

export function ParkWeather({ parkCode, days, alerts, emoji }: {
  parkCode: string;
  days: ForecastDay[];
  alerts: WeatherAlert[];
  emoji: (shortForecast: string) => string;
}) {
  const { primary } = useColors();
  const fmtTemp = useFormatTemp();
  const tempUnit = useTemperatureUnit();
  const distanceUnit = useDistanceUnit();
  const scale = useCardScale();
  const cardW = CARD_W * scale;
  const [picked, setPicked] = useState<string | null>(null);
  // Hour by hour is asked for the first time a day is opened.
  const [hours, setHours] = useState<ForecastHour[] | 'failed' | null>(null);
  const loading = useRef(false);

  const sel = days.find(d => d.day.startTime === picked) ?? null;
  const selHours = sel && Array.isArray(hours) ? hoursFor(hours, sel) : [];

  const pick = (start: string) => {
    setPicked(p => (p === start ? null : start));
    if (Array.isArray(hours) || loading.current) return;
    loading.current = true;
    setHours(null);
    fetch(`${BASE}/api/parks/${parkCode}/weather/hourly`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => setHours(d.hours))
      .catch(() => setHours('failed'))
      .finally(() => { loading.current = false; });
  };

  return (
    <View style={{ gap: 10 }}>
      {alerts.map(a => <AlertCard key={a.id} alert={a} />)}

      {days.length > 0 && (
        // A 7-day strip that snaps card by card (v2.1 redesign).
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -16 }}
          contentContainerStyle={{ gap: GAP, paddingHorizontal: 16, paddingBottom: 4 }}
          snapToInterval={cardW + GAP}
          decelerationRate="fast"
        >
          {days.map(({ day, night }) => {
            const on = day.startTime === picked;
            return (
              <TouchableOpacity
                key={day.startTime}
                style={[styles.card, { width: cardW }, on && { borderColor: primary, borderWidth: 1.5, margin: -1 }]}
                onPress={() => pick(day.startTime)}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                accessibilityHint="Shows the day hour by hour"
              >
                <Text style={styles.day} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{forecastDayLabel(day, 'long')}</Text>
                <Text style={styles.emoji}>{isClearNight(day) ? '🌙' : emoji(day.shortForecast)}</Text>
                <Text style={styles.temp}>{fmtTemp(day.temperature, day.temperatureUnit)}{tempUnit}</Text>
                {night && <Text style={styles.low}>{fmtTemp(night.temperature, night.temperatureUnit)} low</Text>}
                <Text style={styles.desc} numberOfLines={2}>{day.shortForecast}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {sel && (
        <View style={styles.detail}>
          <Text style={styles.date}>{forecastDate(sel.day.startTime)}</Text>
          {!!sel.day.detailedForecast && <Text style={styles.text}>{sel.day.detailedForecast}</Text>}
          {!!sel.night?.detailedForecast && (
            <Text style={styles.text}>
              <Text style={{ color: C.ink, fontWeight: '700' }}>Night: </Text>{sel.night.detailedForecast}
            </Text>
          )}
          {hours === null && <View style={[styles.hoursLoading, { height: 112 * scale }]} accessibilityLabel="Loading the hourly forecast" />}
          {hours === 'failed' && <Text style={styles.small}>The hourly forecast isn&apos;t available right now.</Text>}
          {Array.isArray(hours) && selHours.length === 0 && <Text style={styles.small}>No hourly forecast for this day yet.</Text>}
          {selHours.length > 0 && (
            <ScrollView
              key={sel.day.startTime}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -16, marginTop: 4 }}
              contentContainerStyle={{ paddingHorizontal: 8 }}
            >
              {selHours.map(h => {
                const wind = windLabel(h.windSpeed, h.windDirection, distanceUnit);
                return (
                  <View
                    key={h.startTime}
                    style={[styles.hour, { width: HOUR_W * scale }]}
                    accessible
                    accessibilityLabel={`${hourLabel(h.startTime)}, ${h.shortForecast}, ${fmtTemp(h.temperature, h.temperatureUnit)}, ${h.precip ?? 0}% chance of rain or snow, wind ${wind}`}
                  >
                    <Text style={styles.hourTime}>{hourLabel(h.startTime)}</Text>
                    <Text style={styles.hourEmoji}>{isClearNight(h) ? '🌙' : emoji(h.shortForecast)}</Text>
                    <Text style={styles.hourTemp}>{fmtTemp(h.temperature, h.temperatureUnit)}</Text>
                    {/* Kept in place on dry hours so the wind lines up. */}
                    <Text style={[styles.hourRain, !h.precip && { opacity: 0 }]}>{h.precip ?? 0}%</Text>
                    <Text style={styles.hourWind}>{wind}</Text>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  alert: { borderRadius: 14 },
  alertHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 13, minHeight: 44 },
  alertTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  alertWhen: { fontSize: 13, color: C.inkSoft, marginTop: 1 },
  alertBody: { gap: 10, paddingHorizontal: 13, paddingBottom: 13 },
  text: { fontSize: 14.5, lineHeight: 21, color: C.inkSoft },
  small: { fontSize: 13, color: C.inkMute },

  card: {
    backgroundColor: C.surfaceAlt, borderRadius: 16, borderWidth: 0.5, borderColor: C.hairline,
    paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 4,
  },
  day: { fontSize: 13, fontWeight: '700', color: C.inkSoft, textAlign: 'center' },
  emoji: { fontSize: 30, lineHeight: 38 },
  temp: { fontSize: 19, fontWeight: '800', color: C.ink },
  low: { fontSize: 12, color: C.inkMute },
  desc: { fontSize: 12, lineHeight: 15, color: C.inkMute, textAlign: 'center' },

  detail: { gap: 6, paddingTop: 4 },
  date: { fontSize: 16, fontWeight: '800', color: C.ink },
  hoursLoading: { borderRadius: 12, backgroundColor: C.surfaceAlt, marginTop: 4 },
  hour: { alignItems: 'center', gap: 2, paddingVertical: 6 },
  hourTime: { fontSize: 12.5, fontWeight: '600', color: C.inkMute },
  hourEmoji: { fontSize: 22, lineHeight: 30 },
  hourTemp: { fontSize: 15, fontWeight: '800', color: C.ink },
  hourRain: { fontSize: 12, fontWeight: '700', color: '#4A8DB5' },
  hourWind: { fontSize: 11, color: C.inkMute, textAlign: 'center' },
});
