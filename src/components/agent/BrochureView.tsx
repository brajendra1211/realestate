import {
  AirVent, ArrowUpDown, BatteryCharging, Bath, BedDouble, Building2, Bus, Car, Cctv, CircleCheck, Compass, CookingPot, Droplets, Dumbbell, Flame,
  FireExtinguisher, Fuel, GraduationCap, Hospital, House, Layers, MapPin, Megaphone, Milestone, Phone, Route, Ruler, School, ShieldCheck, Shirt,
  ShoppingBag, ShoppingCart, Sofa, TrainFront, Trees, Tv, Users, Utensils, WashingMachine, Waves, Wifi, Baby, type LucideIcon,
} from "lucide-react";
import type { BrochureData } from "@/lib/brochure";
import { parseNearbyNote } from "@/lib/amenityLookup";
import { formatIndianShortPrice, FURNISHING_LABELS, PROPERTY_TYPE_LABELS } from "@/lib/format";
import { showsGaj } from "@/lib/propertyTypeSpec";

const NAVY = "#0A2150";
const RED = "#E3141E";
const YELLOW = "#FFE51F";
const SCRIPT = "'Kaushan Script', cursive";

// First match wins, so "parking" stands before "park".
const ICONS: [RegExp, LucideIcon][] = [
  [/lift|elevator/i, ArrowUpDown], [/parking|garage/i, Car], [/cctv|camera/i, Cctv], [/security|guard|gated/i, ShieldCheck], [/pool|swim/i, Waves],
  [/gym|fitness/i, Dumbbell], [/park|garden|landscap|green/i, Trees], [/play|kid/i, Baby], [/club|hall/i, Building2], [/power|backup|generator|electric/i, BatteryCharging],
  [/fire/i, FireExtinguisher], [/gas/i, Flame], [/bath|washroom|toilet/i, Bath], [/water|rain|drain|sewer/i, Droplets], [/wi-?fi|internet/i, Wifi], [/\bac\b|air/i, AirVent],
  [/laundry|washing/i, WashingMachine], [/\btv\b/i, Tv], [/intercom|phone/i, Phone], [/wardrobe|cupboard/i, Shirt], [/kitchen/i, CookingPot], [/meal|food|cafe|dining/i, Utensils],
  [/sofa/i, Sofa], [/\bbed|sharing|room/i, BedDouble], [/floor/i, Layers], [/facing/i, Compass], [/road|street/i, Route], [/area|length|width|size|front|height/i, Ruler],
  [/mall/i, ShoppingBag], [/school/i, School], [/college/i, GraduationCap], [/hospital/i, Hospital], [/metro|railway/i, TrainFront], [/bus/i, Bus],
  [/grocery|market/i, ShoppingCart], [/petrol/i, Fuel], [/highway/i, Milestone], [/visit/i, House], [/call/i, Phone], [/partner/i, Users],
];
const iconFor = (text: string) => ICONS.find(([re]) => re.test(text))?.[1] ?? CircleCheck;

/** Font size at which this line of heavy capitals, with its brush around it, still fits the left column. */
const fit = (text: string, max: number, width = 455) => Math.min(max, Math.floor((width - 28) / (text.length * 0.72 + 0.8)));

/** Longer text goes on two lines, broken at the space nearest the middle. */
function twoLines(text: string, max: number) {
  if (text.length <= max || !text.includes(" ")) return [text];
  const mid = text.length / 2;
  const cut = [...text.matchAll(/ /g)].map((m) => m.index).reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
  return [text.slice(0, cut), text.slice(cut + 1)];
}
const longest = (lines: string[]) => lines.reduce((a, b) => (b.length > a.length ? b : a));

/** A line of text on a stroke of paint. */
function Brush({ color, ink, size, children, style }: { color: string; ink: string; size: number; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ position: "relative", width: "fit-content", transform: "rotate(-3deg)", padding: `${size * 0.1}px ${size * 0.4 + 14}px`, ...style }}>
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        <path
          fill={color}
          d="M7 10 L22 5 L90 8 L180 2 L300 6 L372 3 L396 9 L382 14 L399 21 L386 27 L394 38 L388 46 L400 55 L387 61 L396 72 L384 79 L392 90 L360 94 L250 97 L140 93 L60 99 L16 94 L3 88 L13 80 L1 70 L11 62 L4 50 L12 40 L0 30 L12 22 Z"
        />
      </svg>
      <div style={{ position: "relative", whiteSpace: "nowrap", color: ink, fontWeight: 900, fontSize: size, lineHeight: 1.02, letterSpacing: -0.5, textTransform: "uppercase" }}>{children}</div>
    </div>
  );
}

function MoneyBox({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div style={{ flex: 1, background: color, borderRadius: 16, padding: "10px 8px 12px", textAlign: "center", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.2 }}>{label}</div>
      <div style={{ fontWeight: 900, fontSize: Math.min(42, Math.floor(208 / (value.length * 0.64))), lineHeight: 1.15, color: color === NAVY ? YELLOW : "#fff", whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}

type Tile = { top: string; name: string };

/** The icon panel: size and rooms, then what the property has, its other details, and what is close by. Eight at most. */
export function tilesOf(d: BrochureData, areaShown: boolean): Tile[] {
  const specs = d.specs ?? [];
  const all: Tile[] = [
    ...(d.areaSqft && !areaShown ? [{ top: `${d.areaSqft.toLocaleString("en-IN")} sq ft`, name: "Area" }] : []),
    ...(d.bathrooms ? [{ top: String(d.bathrooms), name: "Bathrooms" }] : []),
    ...(d.floor ? [{ top: d.floor, name: "Floor" }] : []),
    ...d.amenities.map((name) => ({ top: "", name })),
    ...specs.filter((s) => s.value === "Yes").map((s) => ({ top: "", name: s.label.replace(/ available$/i, "") })),
    ...specs.filter((s) => !["Yes", "No", "None", "0"].includes(s.value) && s.value.length <= 18 && s.label !== "Pin code").map((s) => ({ top: s.value, name: s.label })),
    ...parseNearbyNote(d.nearby.join(" | ")).map((n) => ({ top: `${n.distanceKm} km`, name: n.category })),
  ];
  // "Lift" and "Lift available" are one thing: one tile per icon, except for the general ones.
  const seen = new Set<LucideIcon>();
  const tiles = all.filter(({ name }) => {
    const icon = iconFor(name);
    if (icon === CircleCheck || icon === Ruler) return true;
    return !seen.has(icon) && !!seen.add(icon);
  });
  // A listing with hardly any details still gets a full row.
  if (tiles.length < 4) tiles.push(...(d.propertyCode ? [{ top: d.propertyCode, name: "Code" }] : []), { top: "", name: "Site visit" }, { top: "", name: "Call or WhatsApp" }, { top: "", name: "Partner help" });
  return tiles.slice(0, tiles.length < 8 ? 4 : 8);
}

const NEAR_FIRST = ["Mall", "School", "Metro/Railway", "Hospital", "College"];

/** The two best-known named places within 2 km. */
function landmarks(d: BrochureData) {
  return parseNearbyNote(d.nearby.join(" | "))
    .filter((n) => NEAR_FIRST.includes(n.category) && n.name && n.name.length <= 26 && n.distanceKm <= 2)
    .sort((a, b) => NEAR_FIRST.indexOf(a.category) - NEAR_FIRST.indexOf(b.category))
    .slice(0, 2)
    .map((n) => (n.category === "Metro/Railway" ? `${n.name} Metro / Railway` : n.name));
}

const HOMES = ["APARTMENT", "PENTHOUSE", "DUPLEX", "VILLA", "INDEPENDENT_HOUSE", "BUILDER_FLOOR", "FARM_HOUSE", "PG"];
const LAND = ["PLOT", "LAND", "COMMERCIAL_PLOT"];
const words = (type: string) =>
  HOMES.includes(type)
    ? { top: ["Better Home", "Brighter Future"], side: ["Spacious", "Comfortable", "Secure"], end: "A Perfect Home For You" }
    : LAND.includes(type)
      ? { top: ["Your Land", "Your Future"], side: ["Invest Today", "Grow", "Tomorrow"], end: "A Smart Place To Invest" }
      : { top: ["Better Place", "Better Business"], side: ["Right Space", "Right Place", "Right Price"], end: "A New Home For Your Business" };

/** Every word and photo the poster prints. The app draws the same poster from this (mobile brochure_poster.dart). */
export function posterOf(d: BrochureData) {
  const isRent = d.listingType === "RENT";
  const typeName = (PROPERTY_TYPE_LABELS[d.propertyType] ?? d.propertyType.replace(/_/g, " ")).split(" / ")[0].replace(/ies$/, "y");
  const furnishing = d.furnishing ? (FURNISHING_LABELS[d.furnishing] ?? d.furnishing.replace(/_/g, " ")).replace("-", " ") : "";
  const headline = twoLines(d.bedrooms ? `${d.bedrooms} BHK` : typeName, 12);
  const underline = [furnishing, d.bedrooms ? typeName : ""].filter(Boolean).join(" ");

  const price = isRent ? `₹${d.price.toLocaleString("en-IN")}` : formatIndianShortPrice(d.price).replace("₹ ", "₹");
  const areaInBox = !d.deposit && !!d.areaSqft;
  const tiles = tilesOf(d, areaInBox);
  const near = landmarks(d);
  const say = words(d.propertyType);
  const locality = twoLines(d.locality ?? d.city, 20);
  const phone = d.agent.phone?.replace(/\D/g, "").slice(-10);

  return {
    top: say.top,
    side: say.side,
    end: say.end,
    headline,
    underline,
    offer: isRent ? "On rent" : "For sale",
    suitsFor: d.suitsFor ?? null,
    near: near.length > 0 ? `Near ${near.join(" & ")}` : [d.society, d.city].filter(Boolean).join(", "),
    locality,
    boxes: [
      { label: isRent ? "RENT / MONTH" : "PRICE", value: price },
      ...(d.deposit
        ? [{ label: "DEPOSIT", value: `₹${d.deposit.toLocaleString("en-IN")}` }]
        : areaInBox
          ? [{ label: showsGaj(d.propertyType) ? `AREA (${Math.round(d.areaSqft! / 9).toLocaleString("en-IN")} GAJ)` : "AREA", value: `${d.areaSqft!.toLocaleString("en-IN")} sq ft` }]
          : []),
    ],
    tiles,
    images: d.images,
    exterior: d.exterior ?? null,
    phone: phone || null,
    partner: `${d.agent.name}${d.agent.code ? ` (${d.agent.code})` : ""}`,
    footer: `${d.propertyCode ? `${d.propertyCode} · ` : ""}${d.city} · www.pronesto.in`,
  };
}

/** A4 (794x1123) poster, filled from the property's own details. Pure markup, print-friendly. */
export function BrochureView({ d }: { d: BrochureData }) {
  const p = posterOf(d);
  const { headline, underline, locality, tiles, phone } = p;

  return (
    <div
      className="pn-brochure"
      style={{
        width: 794, height: 1123, position: "relative", overflow: "hidden", background: "#fff", color: NAVY,
        fontFamily: "'Montserrat', sans-serif", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800;900&family=Kaushan+Script&display=swap" rel="stylesheet" />

      {/* top: logo and the building */}
      <div style={{ position: "absolute", inset: "0 0 auto 0", height: 176, background: NAVY }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={d.exterior ?? "/brand/poster-building.svg"} alt="" style={{ position: "absolute", right: 0, top: 0, width: 470, height: 176, objectFit: "cover" }} />
        <div style={{ position: "absolute", right: 0, top: 0, width: 470, height: 176, background: `linear-gradient(90deg, ${NAVY} 0%, rgba(10,33,80,.1) 34%, rgba(10,33,80,0) 58%, rgba(10,33,80,.45) 100%)` }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-dark.svg" alt="Pronesto" style={{ position: "absolute", left: 32, top: 30, height: 80, width: "auto" }} />
        <div style={{ position: "absolute", left: 34, top: 124, color: "#fff", fontSize: 17, fontWeight: 600 }}>Your Dream Property, Our Priority</div>
        <div style={{ position: "absolute", right: 26, top: 22, color: "#fff", fontFamily: SCRIPT, fontSize: 27, lineHeight: 1.15, textAlign: "right", transform: "rotate(-4deg)", textShadow: "0 2px 6px rgba(0,0,0,.6)" }}>
          {p.top[0]}<br />{p.top[1]}
          <div style={{ height: 3, borderRadius: 3, background: RED, marginTop: 3 }} />
        </div>
      </div>

      {/* bottom band, behind the photos and the facilities */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 345, background: NAVY, borderTopLeftRadius: 60 }} />

      {/* photos */}
      <div style={{ position: "absolute", right: 0, top: 176, width: 300, height: 609, display: "flex", flexDirection: "column", gap: 7, boxSizing: "border-box", border: "solid #fff", borderWidth: "7px 0 7px 7px", background: "#fff" }}>
        {d.images.length > 0 ? (
          d.images.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt={d.title} style={{ width: "100%", flex: "1 1 0", minHeight: 0, objectFit: "cover", display: "block" }} />
          ))
        ) : (
          <div style={{ flex: 1, position: "relative", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, textAlign: "center", color: "#fff", background: `${NAVY} url(/brand/hero-rent.svg) 30% bottom / auto 100%` }}>
            <House size={92} strokeWidth={1.6} color={YELLOW} />
            <div style={{ fontWeight: 900, fontSize: 25, lineHeight: 1.2 }}>CALL FOR PHOTOS<br />&amp; SITE VISIT</div>
          </div>
        )}
      </div>

      {/* what it is */}
      <div style={{ position: "absolute", left: 24, top: 190, width: 462, height: 578, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <Brush color={RED} ink="#fff" size={58}>Available</Brush>
          <Brush color={YELLOW} ink={NAVY} size={fit(longest(headline), 104)} style={{ marginTop: -4, marginLeft: 10 }}>
            {headline.map((h) => <div key={h}>{h}</div>)}
          </Brush>
          {underline && <Brush color={NAVY} ink="#fff" size={fit(underline, 34)} style={{ marginTop: -2, marginLeft: 4 }}>{underline}</Brush>}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 2 }}>
            <Brush color={RED} ink="#fff" size={48}>{p.offer}</Brush>
            {d.suitsFor && (
              <div style={{ display: "flex", alignItems: "center", gap: 7, background: NAVY, color: "#fff", borderRadius: 12, padding: "8px 12px", fontWeight: 800, fontSize: 13.5, lineHeight: 1.15, textTransform: "uppercase", minWidth: 0 }}>
                <Users size={24} style={{ flexShrink: 0 }} />{d.suitsFor}
              </div>
            )}
          </div>
        </div>

        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <MapPin size={50} fill={RED} color="#fff" strokeWidth={1.6} style={{ flexShrink: 0 }} />
            <div style={{ fontWeight: 800, fontSize: 21, lineHeight: 1.2, textTransform: "uppercase" }}>
              {p.near}
            </div>
          </div>
          <Brush color={YELLOW} ink={NAVY} size={fit(longest(locality), 48)} style={{ marginTop: 4, transform: "rotate(-1.5deg)" }}>
            {locality.map((l) => <div key={l}>{l}</div>)}
          </Brush>
        </div>

        <div style={{ display: "flex", gap: 12 }}>
          {p.boxes.map((b, i) => <MoneyBox key={b.label} color={i ? NAVY : RED} label={b.label} value={b.value} />)}
        </div>
      </div>

      {/* facilities */}
      {tiles.length > 0 && (
        <div style={{ position: "absolute", left: 0, top: 798, width: 494, height: 178, background: "#F3F6FC", borderRadius: "0 26px 26px 0", boxSizing: "border-box", padding: "10px 14px 10px 24px", display: "grid", gridTemplateColumns: `repeat(${Math.min(4, tiles.length)}, minmax(0, 1fr))`, alignItems: "center" }}>
          {tiles.map((x, i) => {
            const Icon = iconFor(x.name);
            const big = tiles.length <= 4 ? 1.35 : 1;
            return (
              <div key={x.name + i} style={{ textAlign: "center", padding: "0 5px", borderLeft: i % 4 ? "1px solid #C9D3E8" : undefined }}>
                <div style={{ width: 36 * big, height: 36 * big, borderRadius: "50%", background: NAVY, margin: "0 auto 5px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Icon size={21 * big} color={YELLOW} strokeWidth={2.2} />
                </div>
                {x.top && <div style={{ fontWeight: 800, fontSize: 12.5 * big, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.top}</div>}
                <div style={{ fontWeight: 700, fontSize: 10.5 * big, lineHeight: 1.2, textTransform: "uppercase", display: "-webkit-box", WebkitLineClamp: x.top ? 1 : 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{x.name}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* side words */}
      <div style={{ position: "absolute", right: 20, top: 806, width: 262, color: "#fff", textAlign: "center" }}>
        <div style={{ fontFamily: SCRIPT, fontSize: 34, lineHeight: 1.12, transform: "rotate(-4deg)" }}>
          {p.side.map((w) => <div key={w}>{w}</div>)}
        </div>
        <div style={{ height: 3, width: 150, borderRadius: 3, background: RED, margin: "6px auto 0", transform: "rotate(-4deg)" }} />
      </div>
      <div style={{ position: "absolute", right: 20, top: 972, width: 210, color: "#fff", textAlign: "center" }}>
        <House size={52} strokeWidth={2} color={YELLOW} style={{ display: "block", margin: "0 auto 4px" }} />
        <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.25 }}>{p.end}</div>
      </div>

      {/* call */}
      <div style={{ position: "absolute", left: 20, top: 978, display: "flex", alignItems: "center", gap: 6 }}>
        <Megaphone size={36} color={YELLOW} fill={RED} style={{ transform: "rotate(-14deg)" }} />
        <Brush color={RED} ink="#fff" size={20} style={{ transform: "rotate(-1.5deg)" }}>Brokerage apply</Brush>
      </div>
      <div style={{ position: "absolute", left: 20, top: 1014, width: 520, height: 62, background: YELLOW, borderRadius: 31, display: "flex", alignItems: "center", gap: 14, boxSizing: "border-box", padding: "0 20px 0 7px" }}>
        <div style={{ width: 48, height: 48, borderRadius: 24, background: RED, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Phone size={28} color="#fff" fill="#fff" />
        </div>
        <div style={{ fontWeight: 900, fontSize: phone ? 53 : 34, lineHeight: 1, letterSpacing: 0.5 }}>{phone ?? "CALL TODAY"}</div>
      </div>
      <div style={{ position: "absolute", left: 24, right: 24, bottom: 10, color: "#fff", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", color: YELLOW, fontSize: 18, fontWeight: 800 }}>{p.partner}</span>
        <span>{p.footer}</span>
      </div>
    </div>
  );
}
