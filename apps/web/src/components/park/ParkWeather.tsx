"use client";

import { useEffect, useState } from "react";
import { ChevronDown, TriangleAlert } from "lucide-react";
import {
  alertStands, alertText, alertWhen, forecastDate, forecastDayLabel, forecastDays, hourLabel, hoursFor, isClearNight, windLabel,
  type ForecastHour, type WeatherAlert, type WeatherForecast,
} from "@parkquest/types";
import { useFormatTemp, useTemperatureUnit } from "@/lib/temperature.client";
import { useDistanceUnit } from "@/lib/distance.client";

// The Weather section on a park's page: NWS alerts, the week, and the day you
// pick hour by hour.

/** NWS alerts in effect at the park. Empty until they load, and if they don't. */
export function useParkAlerts(parkCode: string): WeatherAlert[] {
  const [alerts, setAlerts] = useState<WeatherAlert[]>([]);
  useEffect(() => {
    let on = true;
    setAlerts([]);
    fetch(`/api/parks/${parkCode}/weather/alerts`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (on && d?.alerts) setAlerts(d.alerts.filter((a: WeatherAlert) => alertStands(a))); })
      .catch(() => {});
    return () => { on = false; };
  }, [parkCode]);
  return alerts;
}

export const alertColor = (a: WeatherAlert) => (a.severity === "Extreme" || a.severity === "Severe" ? "#C0453A" : "#B0701A");

function AlertCard({ alert }: { alert: WeatherAlert }) {
  const [open, setOpen] = useState(false);
  const color = alertColor(alert);
  const when = alertWhen(alert);
  return (
    <div style={{ borderRadius: 12, background: `color-mix(in srgb, ${color} 11%, var(--surface))`, border: `0.5px solid color-mix(in srgb, ${color} 35%, transparent)` }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "11px 14px", background: "none", border: "none", cursor: "pointer", textAlign: "left" }}
      >
        <TriangleAlert size={17} strokeWidth={2.2} style={{ color, flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{alert.event}</span>
          {when && <span style={{ display: "block", fontSize: 12.5, color: "var(--ink-soft)", marginTop: 1 }}>{when}</span>}
        </span>
        <ChevronDown size={13} strokeWidth={2.2} style={{ color: "var(--ink-mute)", flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }} />
      </button>
      {open && (
        <div style={{ padding: "0 14px 13px", fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)", whiteSpace: "pre-line", overflowWrap: "break-word" }}>
          {alertText(alert.description)}
          {alert.instruction && <div style={{ marginTop: 10, color: "var(--ink)", fontWeight: 600 }}>{alertText(alert.instruction)}</div>}
          <div style={{ marginTop: 10, fontSize: 12, color: "var(--ink-mute)" }}>{alert.sender}</div>
        </div>
      )}
    </div>
  );
}

export function ParkWeather({ parkCode, forecast, alerts, note, emoji }: {
  parkCode: string;
  forecast: WeatherForecast | null;
  alerts: WeatherAlert[];
  /** The park's own words about its weather, from NPS. */
  note?: string | null;
  emoji: (shortForecast: string) => string;
}) {
  const fmtTemp = useFormatTemp();
  const tempUnit = useTemperatureUnit();
  const distanceUnit = useDistanceUnit();
  const [picked, setPicked] = useState<string | null>(null);
  // Hour by hour is asked for the first time a day is opened.
  const [hours, setHours] = useState<ForecastHour[] | "loading" | "failed" | null>(null);

  const days = forecastDays(forecast?.periods ?? []);
  const sel = days.find((d) => d.day.startTime === picked) ?? null;
  const selHours = sel && Array.isArray(hours) ? hoursFor(hours, sel) : [];

  const pick = (start: string) => {
    setPicked((p) => (p === start ? null : start));
    if (hours === null || hours === "failed") {
      setHours("loading");
      fetch(`/api/parks/${parkCode}/weather/hourly`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((d) => setHours(d.hours))
        .catch(() => setHours("failed"));
    }
  };

  const card: React.CSSProperties = { background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {alerts.map((a) => <AlertCard key={a.id} alert={a} />)}

      {days.length > 0 && (
        // A strip that snaps day by day as it scrolls (design doc: Web → Park page).
        <div style={{ display: "flex", gap: 8, overflowX: "auto", scrollSnapType: "x proximity", padding: "1px 1px 4px" }}>
          {days.map(({ day, night }) => {
            const on = day.startTime === picked;
            return (
              <button
                key={day.startTime}
                type="button"
                onClick={() => pick(day.startTime)}
                aria-expanded={on}
                style={{
                  flex: "0 0 112px", scrollSnapAlign: "start", padding: "12px 8px", borderRadius: 14, cursor: "pointer", font: "inherit",
                  background: "var(--surface)", border: "0.5px solid var(--hairline)", boxShadow: on ? "0 0 0 1.5px var(--primary)" : "none",
                  textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 700, color: on ? "var(--ink)" : "var(--ink-mute)" }}>{forecastDayLabel(day, "short")}</span>
                <span style={{ fontSize: 30, lineHeight: 1 }}>{isClearNight(day) ? "🌙" : emoji(day.shortForecast)}</span>
                <span style={{ fontWeight: 800, fontSize: 15, color: "var(--ink)", lineHeight: 1 }}>{fmtTemp(day.temperature, day.temperatureUnit)}{tempUnit}</span>
                {night && <span style={{ fontSize: 11, color: "var(--ink-mute)", fontWeight: 500 }}>{fmtTemp(night.temperature, night.temperatureUnit)}</span>}
                <span style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.3, marginTop: 2 }}>{day.shortForecast}</span>
              </button>
            );
          })}
        </div>
      )}

      {sel && (
        <div style={{ ...card, padding: "14px 16px" }}>
          <div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--ink)" }}>{forecastDate(sel.day.startTime)}</div>
          {[sel.day, sel.night].map((p) => p?.detailedForecast && (
            <p key={p.startTime} style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)" }}>
              {!p.isDaytime && sel.day.isDaytime && <strong style={{ color: "var(--ink)" }}>Night: </strong>}
              {p.detailedForecast}
            </p>
          ))}
          {hours === "loading" && <div style={{ marginTop: 12, height: 104, borderRadius: 10, background: "var(--surface-alt)" }} role="status" aria-label="Loading the hourly forecast" />}
          {hours === "failed" && <div style={{ marginTop: 12, fontSize: 12.5, color: "var(--ink-mute)" }}>The hourly forecast isn&apos;t available right now.</div>}
          {Array.isArray(hours) && selHours.length === 0 && <div style={{ marginTop: 12, fontSize: 12.5, color: "var(--ink-mute)" }}>No hourly forecast for this day yet.</div>}
          {selHours.length > 0 && (
            <div tabIndex={0} role="group" aria-label="Hour by hour" style={{ display: "flex", overflowX: "auto", margin: "12px -16px 0", padding: "12px 10px 4px", borderTop: "0.5px solid var(--hairline)" }}>
              {selHours.map((h) => (
                <div key={h.startTime} title={h.humidity == null ? h.shortForecast : `${h.shortForecast}, ${h.humidity}% humidity`} style={{ flex: "0 0 68px", textAlign: "center", fontSize: 12, color: "var(--ink-mute)", lineHeight: 1.35 }}>
                  <div style={{ fontWeight: 600 }}>{hourLabel(h.startTime)}</div>
                  <div style={{ fontSize: 21, lineHeight: 1.4 }}>{isClearNight(h) ? "🌙" : emoji(h.shortForecast)}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>{fmtTemp(h.temperature, h.temperatureUnit)}</div>
                  {/* Kept in place on dry hours so the wind lines up. */}
                  <div style={{ color: "#3D7EA6", fontWeight: 700, visibility: h.precip ? "visible" : "hidden" }}>{h.precip ?? 0}%</div>
                  <div style={{ fontSize: 11 }}>{windLabel(h.windSpeed, h.windDirection, distanceUnit)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {note && <div style={{ ...card, padding: "14px 18px", fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.6 }}>{note}</div>}
    </div>
  );
}
