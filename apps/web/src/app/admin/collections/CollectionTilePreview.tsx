import { LineIcon } from "@/components/LineIcon";

// Explore's collection tile (components/explore/ExploreSections.tsx
// CollectionTile) without the link or a person's progress: "N parks" where
// Explore says "N of M".

export function CollectionTilePreview({ c, dim = false }: {
  c: { name: string; subtitle: string; icon: string; color_start: string; color_end: string; total: number };
  dim?: boolean;
}) {
  return (
    <div style={{
      position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between",
      height: 150, padding: 14, borderRadius: 20, color: "#FFFBF1", overflow: "hidden",
      background: `linear-gradient(150deg, ${c.color_start}, ${c.color_end})`, opacity: dim ? 0.55 : 1,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <LineIcon name={c.icon} size={24} color="#FFFBF1" />
        {c.total > 0 && (
          <span style={{ fontSize: 12.5, fontWeight: 700, padding: "3px 8px", borderRadius: 9, background: "rgba(0,0,0,0.25)" }}>
            {c.total} {c.total === 1 ? "park" : "parks"}
          </span>
        )}
      </div>
      <div>
        <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.3 }}>{c.name || "Collection name"}</div>
        <div style={{ fontSize: 13, color: "rgba(255,251,241,0.8)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.subtitle || "Subtitle"}</div>
      </div>
    </div>
  );
}
