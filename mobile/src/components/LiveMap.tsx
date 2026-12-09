import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView, WebViewMessageEvent, WebViewProps } from 'react-native-webview';

const MapWebView = WebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebView> }>;
import {
  BANDUNG_CENTER,
  MAP_FIT_MAX_ZOOM,
  MAP_DETAIL_ZOOM,
  MAP_HEADING_MIN_M,
  MAP_STOP_ZOOM,
  MAP_STOP_MARKER_LIMIT,
  MAP_USER_ZOOM,
} from '../config/constants';
import {
  MAP_ATTRIBUTION,
  MAP_FALLBACK_TILES,
  MAP_HIDDEN_LAYERS,
  MAP_LAYER_FILTERS,
  MAP_STYLE_URL,
  MAPLIBRE_LEAFLET_VERSION,
  MAPLIBRE_VERSION,
} from '../config/mapStyle';
import { svgData } from '../icons/svgData';
import { pinShape, spotKey } from '../logic/partners';
import { PartnerSpot } from '../types/partner';
import { spotIcon } from './PartnerParts';
import { directionsOf } from '../logic/direction';
import { LatLng } from '../logic/geo';
import { isHexColor, operatorOf, plateTextColor } from '../logic/plate';
import { directionKey, headingFromMove, headingOnLine, routeLines } from '../logic/route';
import { crowdLevel } from '../logic/vehicles';
import { useTheme } from '../theme/ThemeContext';
import { Corridor, CrowdStatus, Stop, Vehicle } from '../types/transit';

/** `place` ids are partner spot keys (`spotKey`). */
export type MapSelection = { kind: 'bus' | 'stop' | 'place'; id: string } | null;

export interface LiveMapHandle {
  centerOn: (point: LatLng) => void;
}

interface LiveMapProps {
  corridors: Corridor[];
  stops?: Stop[];
  vehicles?: Vehicle[];
  user?: LatLng | null;
  selection?: MapSelection;
  /** Corridor drawn at full strength; others are dimmed (Detail koridor). */
  focusCorridorId?: string;
  /** With a focused corridor: draw only the line towards this terminal. */
  focusToward?: string;
  onSelect?: (selection: MapSelection) => void;
  /** Accessibility label of the map area. */
  label: string;
  style?: StyleProp<ViewStyle>;
  /** Room at the bottom for a sheet, so fitted content is not hidden behind it. */
  bottomInset?: number;
  /** Room at the top for overlaid controls (Peta tab chips). */
  topInset?: number;
  /** Open on the user's position when it is known, instead of fitting the whole network (Peta tab). */
  startAtUser?: boolean;
  /** Text on the bus marker: operator and corridor code (network map) or the plate number (one corridor). */
  busLabel?: 'corridor' | 'plate';
  /** The map fits the visible content again each time this value changes to a new non-empty value. */
  fitKey?: string;
  /** Level shown on each bus marker; defaults to the model value. */
  levelOf?: (vehicle: Vehicle) => CrowdStatus;
  /** Partner places and story points ("Wisata & Cerita" layer); drawn at every zoom, not fitted. */
  spots?: PartnerSpot[];
}

/** Server text goes into marker HTML, so it is escaped first. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function buildHtml(dark: boolean, stopIcon: string, busIcon: string): string {
  // The inverted raster tiles are only the fallback; the vector map has its own dark style.
  const tileFilter = dark ? 'filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9);' : '';
  const theme = dark ? 'dark' : 'light';
  const base = {
    url: MAP_STYLE_URL[theme],
    hide: MAP_HIDDEN_LAYERS[theme],
    filters: MAP_LAYER_FILTERS[theme],
    attribution: MAP_ATTRIBUTION,
    fallback: MAP_FALLBACK_TILES,
  };
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.css"/>
<style>
html,body,#map{margin:0;padding:0;width:100%;height:100%;background:${dark ? '#141C2E' : '#E8ECF2'};font-family:sans-serif;}
.raster .leaflet-tile-pane{${tileFilter}}
.leaflet-control-attribution{font-size:11px!important;background:${dark ? 'rgba(20,28,46,.85)' : 'rgba(255,255,255,.85)'}!important;color:${dark ? '#A3ADC2' : '#5B6478'}!important;}
.leaflet-control-attribution a{color:inherit!important;}
.bus{position:absolute;width:44px;height:44px;transform:translate(-50%,-50%);}
.bus.dim{opacity:.45;}
.top{position:absolute;left:8px;top:8px;width:28px;height:28px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4));}
.top svg{width:28px;height:28px;display:block;}
.far .top{left:12px;top:12px;width:20px;height:20px;}
.far .top svg{width:20px;height:20px;}
.bus.sel .top{filter:drop-shadow(0 0 2px ${dark ? '#7AA2FF' : '#1D4FC4'}) drop-shadow(0 0 1px ${dark ? '#7AA2FF' : '#1D4FC4'});}
.lbl{position:absolute;left:22px;top:38px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;padding:2px 4px 2px 2px;border-radius:999px;background:${dark ? '#141C2E' : '#FFFFFF'};border:1px solid ${dark ? '#26324A' : '#D9DFEA'};box-shadow:0 1px 3px rgba(0,0,0,.3);white-space:nowrap;}
.lbl svg{width:20px;height:20px;display:block;}
.far .lbl{display:none;}
.code{font:600 12px/16px sans-serif;padding:1px 6px;border-radius:999px;}
/* Selected bus: a small message box above the bus, its arrow pointing at the bus. */
.bus.sel .lbl,.far .bus.sel .lbl{display:flex;top:auto;bottom:44px;padding:4px 6px 4px 4px;border-radius:8px;border-color:${dark ? '#7AA2FF' : '#1D4FC4'};box-shadow:0 2px 6px rgba(0,0,0,.3);}
.far .bus.sel .lbl{bottom:40px;}
.bus.sel .lbl::after{content:'';position:absolute;left:50%;bottom:-6px;width:10px;height:10px;background:${dark ? '#141C2E' : '#FFFFFF'};border-right:1px solid ${dark ? '#7AA2FF' : '#1D4FC4'};border-bottom:1px solid ${dark ? '#7AA2FF' : '#1D4FC4'};transform:translateX(-50%) rotate(45deg);}
.stop{position:absolute;width:44px;height:44px;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;}
.stop i{width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;background:${dark ? '#141C2E' : '#FFFFFF'};border:1px solid ${dark ? '#26324A' : '#D9DFEA'};box-shadow:0 1px 2px rgba(0,0,0,.25);}
.stop.sel i{border:2px solid ${dark ? '#7AA2FF' : '#1D4FC4'};}
.stop svg{width:16px;height:16px;display:block;}
.place{position:absolute;min-width:44px;height:44px;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;}
.place i{display:flex;align-items:center;gap:2px;padding:3px;background:${dark ? '#141C2E' : '#FFFFFF'};border:1px solid ${dark ? '#26324A' : '#D9DFEA'};box-shadow:0 1px 3px rgba(0,0,0,.3);}
.place.round i{border-radius:999px;}.place.square i{border-radius:8px;}.place.pill i{border-radius:999px;padding:3px 6px;}
.place.sel i{border:2px solid ${dark ? '#7AA2FF' : '#1D4FC4'};padding:2px;}.place.pill.sel i{padding:2px 5px;}
.place svg{width:20px;height:20px;display:block;}
.me{width:14px;height:14px;border-radius:50%;background:${dark ? '#7AA2FF' : '#1D4FC4'};border:2px solid #fff;box-shadow:0 0 0 6px rgba(29,79,196,.25);transform:translate(-50%,-50%);position:absolute;}
</style></head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.js"></script>
<script src="https://unpkg.com/@maplibre/maplibre-gl-leaflet@${MAPLIBRE_LEAFLET_VERSION}/leaflet-maplibre-gl.js"></script>
<script>
var map=L.map('map',{zoomControl:false,attributionControl:true}).setView([${BANDUNG_CENTER.latitude},${BANDUNG_CENTER.longitude}],12);
map.attributionControl.setPrefix(false);
var BASE=${JSON.stringify(base)};
function rasterBase(){document.body.className='raster';L.tileLayer(BASE.fallback,{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);}
function hasWebGl(){try{var c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'));}catch(e){return false;}}
if(!hasWebGl()||typeof L.maplibreGL!=='function'){rasterBase();}
else{fetch(BASE.url).then(function(r){if(!r.ok)throw new Error('style '+r.status);return r.json();}).then(function(st){
 st.layers=st.layers.filter(function(l){return BASE.hide.indexOf(l.id)<0;}).map(function(l){if(BASE.filters[l.id])l.filter=BASE.filters[l.id];return l;});
 L.maplibreGL({style:st,attributionControl:{customAttribution:BASE.attribution}}).addTo(map);}).catch(rasterBase);}
var routes=L.layerGroup().addTo(map),places=L.layerGroup().addTo(map),stops=L.layerGroup().addTo(map),buses=L.layerGroup().addTo(map),me=L.layerGroup().addTo(map);
var fitted=false,atUser=false,lastFit='',stopData=[],stopSel=null;
var STOP_ICON=${JSON.stringify(stopIcon)},BUS_ICON=${JSON.stringify(busIcon)};
function isFar(){return map.getZoom()<${MAP_DETAIL_ZOOM};}
// Below MAP_STOP_ZOOM only a selected stop stays on the map, so the user still sees what they picked.
function drawStops(){stops.clearLayers();var far=map.getZoom()<${MAP_STOP_ZOOM};
 stopData.forEach(function(s){var sel=stopSel===s.id;if(far&&!sel)return;
  var m=L.marker([s.lat,s.lng],{icon:L.divIcon({className:'',html:'<div class="stop'+(sel?' sel':'')+'"><i>'+STOP_ICON+'</i></div>',iconSize:[0,0]}),zIndexOffset:sel?900:-100,keyboard:false});
  m.on('click',function(e){L.DomEvent.stopPropagation(e);post({kind:'stop',id:s.id});});m.addTo(stops);});}
// The bus labels are shown or hidden with one class on the map, without drawing the markers again.
function setDetail(){document.getElementById('map').classList.toggle('far',isFar());}
map.on('zoomend',function(){setDetail();drawStops();});setDetail();
function post(m){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify(m));}}
map.on('click',function(){post({kind:null});});
function decode(str){var i=0,lat=0,lng=0,out=[];while(i<str.length){var b,s=0,r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lat+=(r&1)?~(r>>1):(r>>1);s=0;r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lng+=(r&1)?~(r>>1):(r>>1);out.push([lat/1e5,lng/1e5]);}return out;}
window.centerOn=function(lat,lng){map.setView([lat,lng],16);};
window.update=function(p){
 routes.clearLayers();places.clearLayers();stops.clearLayers();buses.clearLayers();me.clearLayers();
 // Partner pins: shape tells the source (round JejakBandung, square LokaCerita, pill both). Never part of the fit.
 (p.places||[]).forEach(function(q){var sel=p.sel&&p.sel.kind==='place'&&p.sel.id===q.id;
  var m=L.marker([q.lat,q.lng],{icon:L.divIcon({className:'',html:'<div class="place '+q.shape+(sel?' sel':'')+'"><i>'+q.icons.join('')+'</i></div>',iconSize:[0,0]}),zIndexOffset:sel?950:-50,keyboard:false});
  m.on('click',function(e){L.DomEvent.stopPropagation(e);post({kind:'place',id:q.id});});m.addTo(places);});
 var bounds=[];
 (p.corridors||[]).forEach(function(c){if(!c.polyline)return;var pts=decode(c.polyline);if(pts.length<2)return;
  L.polyline(pts,{color:c.color,weight:c.dim?3:4,opacity:c.dim?0.35:0.9,interactive:false}).addTo(routes);
  if(!c.dim){bounds.push(pts[0]);bounds.push(pts[pts.length-1]);pts.forEach(function(q,i){if(i%10===0)bounds.push(q);});}});
 stopData=p.stops||[];stopSel=p.sel&&p.sel.kind==='stop'?p.sel.id:null;
 stopData.forEach(function(s){bounds.push([s.lat,s.lng]);});drawStops();
 (p.buses||[]).forEach(function(v){var sel=p.sel&&p.sel.kind==='bus'&&p.sel.id===v.id;
  var html='<div class="bus'+(sel?' sel':'')+(v.dim?' dim':'')+'"><div class="top" style="color:'+v.fill+';transform:rotate('+(v.heading||0)+'deg)">'+BUS_ICON+'</div><div class="lbl"><span class="code" style="background:'+v.fill+';color:'+v.text+'">'+v.label+'</span>'+v.icon+'</div></div>';
  var m=L.marker([v.lat,v.lng],{icon:L.divIcon({className:'',html:html,iconSize:[0,0]}),zIndexOffset:sel?1000:0,keyboard:false});
  m.on('click',function(e){L.DomEvent.stopPropagation(e);post({kind:'bus',id:v.id});});m.addTo(buses);if(!v.dim)bounds.push([v.lat,v.lng]);});
 if(p.user){L.marker([p.user.latitude,p.user.longitude],{icon:L.divIcon({className:'',html:'<div class="me"></div>',iconSize:[0,0]}),interactive:false}).addTo(me);}
 if(p.startAtUser&&p.user&&!atUser){map.setView([p.user.latitude,p.user.longitude],${MAP_USER_ZOOM},{animate:false});map.panBy([0,(p.bottom||0)/2],{animate:false});atUser=true;fitted=true;}
 if(p.fit&&p.fit!==lastFit&&bounds.length>0){map.fitBounds(bounds,{paddingTopLeft:[16,16+(p.top||0)],paddingBottomRight:[16,16+(p.bottom||0)],maxZoom:${MAP_FIT_MAX_ZOOM}});fitted=true;}
 lastFit=p.fit||'';
 if(!fitted&&bounds.length>0){map.fitBounds(bounds,{paddingTopLeft:[16,16+(p.top||0)],paddingBottomRight:[16,16+(p.bottom||0)],maxZoom:${MAP_FIT_MAX_ZOOM}});fitted=true;}
};
post({kind:'ready'});
</script></body></html>`;
}

/**
 * OpenFreeMap base map with corridor lines, stops and buses seen from above, turned to their direction.
 * From MAP_DETAIL_ZOOM each bus gets a label (corridor or plate) with a crowding badge; from MAP_STOP_ZOOM the stops appear.
 * A selected bus shows its label as a small message box pointing at the bus.
 */
export const LiveMap = forwardRef<LiveMapHandle, LiveMapProps>(function LiveMap(
  {
    corridors,
    stops = [],
    vehicles = [],
    user,
    selection,
    focusCorridorId,
    focusToward,
    onSelect,
    label,
    style,
    bottomInset = 0,
    topInset = 0,
    startAtUser = false,
    busLabel = 'corridor',
    fitKey,
    levelOf = crowdLevel,
    spots = [],
  },
  ref
) {
  const { c, scheme } = useTheme();
  const webRef = useRef<WebView>(null);
  const ready = useRef(false);
  /** A centre asked for before the page was ready (e.g. opening Peta on a given stop); applied on ready. */
  const pendingCenter = useRef<LatLng | null>(null);
  const html = useMemo(() => buildHtml(scheme === 'dark', svgData.halte[scheme], svgData['bus-atas'][scheme]), [scheme]);
  const corridorById = useMemo(() => new Map(corridors.map((k) => [k.id, k])), [corridors]);
  const lines = useMemo(() => routeLines(corridors), [corridors]);
  /** Last position and direction of each bus, for buses off their line (direction from their last move). */
  const lastMove = useRef(new Map<string, { at: LatLng; heading: number | null }>());

  const payload = useMemo(() => {
    const fillOf = (k?: Corridor) =>
      operatorOf(k) === 'TMB' ? c.tmbPlate : isHexColor(k?.color) ? k!.color! : c.primary;
    return {
      bottom: bottomInset,
      top: topInset,
      startAtUser,
      fit: fitKey ?? '',
      sel: selection,
      user: user ?? null,
      places: spots.map((spot) => {
        const shape = pinShape(spot);
        const icons = shape === 'pill' ? [spotIcon(spot), 'cerita' as const] : [spotIcon(spot)];
        return { id: spotKey(spot), lat: spot.latitude, lng: spot.longitude, shape, icons: icons.map((n) => svgData[n][scheme]) };
      }),
      // One line per direction: the return trip often runs on other streets (one-way roads).
      corridors: corridors.flatMap((k) => {
        const focused = k.id === focusCorridorId;
        return directionsOf(k)
          .filter((d) => d.polyline && (!focused || !focusToward || d.toward === focusToward))
          .map((d) => ({ polyline: d.polyline, color: fillOf(k), dim: Boolean(focusCorridorId && !focused) }));
      }),
      stops: stops.slice(0, MAP_STOP_MARKER_LIMIT).map((s) => ({ id: s.id, lat: s.latitude, lng: s.longitude })),
      buses: vehicles
        .filter((v) => Number.isFinite(v.latitude) && Number.isFinite(v.longitude) && (v.latitude !== 0 || v.longitude !== 0))
        .map((v) => {
          const k = corridorById.get(v.corridor) ?? v.expand?.corridor;
          const fill = fillOf(k);
          const level = levelOf(v);
          // Direction of travel: along the line of its own direction; off that line, from the bus's last move.
          const prev = lastMove.current.get(v.id);
          const moved = prev ? headingFromMove(prev.at, v, MAP_HEADING_MIN_M) : null;
          const moveHeading = moved ?? prev?.heading ?? null;
          lastMove.current.set(v.id, {
            at: !prev || moved !== null ? { latitude: v.latitude, longitude: v.longitude } : prev.at,
            heading: moveHeading,
          });
          const onLine = v.off_route ? null : headingOnLine(v, lines.get(directionKey(v.corridor, v.toward)) ?? []);
          const heading = onLine ?? moveHeading;
          // No crowding icon for an off-route bus: the model value means nothing there.
          const icon = v.off_route
            ? ''
            : svgData[level === 'RED' ? 'penumpang-padat' : level === 'YELLOW' ? 'penumpang-sedang' : 'penumpang-longgar'][scheme];
          return {
            id: v.id,
            lat: v.latitude,
            lng: v.longitude,
            label: escapeHtml(busLabel === 'plate' ? v.plate_number : `${operatorOf(k)} ${k?.code ?? ''}`.trim()),
            heading: heading === null ? null : Math.round(heading),
            fill,
            text: plateTextColor(fill),
            icon,
            // Off-route buses (depot trip, detour) are drawn faded, like buses of other corridors.
            dim: Boolean((focusCorridorId && v.corridor !== focusCorridorId) || v.off_route),
          };
        }),
    };
  }, [
    corridors,
    stops,
    vehicles,
    user,
    selection,
    focusCorridorId,
    focusToward,
    corridorById,
    lines,
    bottomInset,
    topInset,
    startAtUser,
    busLabel,
    fitKey,
    levelOf,
    spots,
    c,
    scheme,
  ]);

  const push = () => {
    if (!ready.current) return;
    webRef.current?.injectJavaScript(`window.update&&window.update(${JSON.stringify(payload)});true;`);
  };

  useEffect(push, [payload]);

  const center = (point: LatLng) =>
    webRef.current?.injectJavaScript(`window.centerOn&&window.centerOn(${point.latitude},${point.longitude});true;`);

  useImperativeHandle(ref, () => ({
    centerOn: (point) => {
      if (ready.current) center(point);
      else pendingCenter.current = point;
    },
  }));

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as { kind: 'bus' | 'stop' | 'place' | 'ready' | null; id?: string };
      if (msg.kind === 'ready') {
        ready.current = true;
        push();
        if (pendingCenter.current) {
          center(pendingCenter.current);
          pendingCenter.current = null;
        }
        return;
      }
      onSelect?.(msg.kind && msg.id ? { kind: msg.kind, id: msg.id } : null);
    } catch {
      // Messages only come from the page above; anything else is ignored.
    }
  };

  return (
    <View style={[styles.frame, { backgroundColor: c.mapLand }, style]} accessible accessibilityLabel={label}>
      {Platform.OS === 'web' ? null : (
        <MapWebView
          key={scheme}
          ref={webRef}
          originWhitelist={['*']}
          source={{ html }}
          javaScriptEnabled
          domStorageEnabled
          onMessage={onMessage}
          onLoadStart={() => {
            ready.current = false;
          }}
          style={[styles.web, { backgroundColor: c.mapLand }]}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  web: { flex: 1 },
});
