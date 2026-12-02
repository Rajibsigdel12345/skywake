// Skywake I118 - graze classification (pure, no three/DOM, no RNG).
//
// classifyGraze(dist2, rs, band) -> "hit" | "graze" | "none"
//   hit:   dist2 <= rs*rs                       (inclusive; same test the
//          enemy bullet hit loop uses - the hit path is byte-identical)
//   graze: rs*rs < dist2 <= (rs+band)^2         (inclusive upper edge; a
//          bolt skimming within `band` units past the collision shell)
//   none:  everything else (or band <= 0 / NaN / negative dist2 -> no graze)
export function classifyGraze(dist2, rs, band) {
  if (!Number.isFinite(dist2) || dist2 < 0 || !Number.isFinite(rs) || rs < 0) return "none";
  const rs2 = rs * rs;
  if (dist2 <= rs2) return "hit";
  if (band > 0 && Number.isFinite(band)) {
    const gr = rs + band;
    if (dist2 <= gr * gr) return "graze";
  }
  return "none";
}
// grazeRadius(rs, band): the outer shell radius used for the graze test.
// Exposed for the render layer (spark placement) and tests. No graze when
// band <= 0 -> returns rs.
export function grazeRadius(rs, band) {
  if (band <= 0 || !Number.isFinite(band)) return rs;
  return rs + band;
}
