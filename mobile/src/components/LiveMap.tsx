import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView, WebViewMessageEvent, WebViewProps } from 'react-native-webview';

const MapWebView = WebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebView> }>;
import {
  BANDUNG_CENTER,
  MAP_FIT_MAX_ZOOM,
  MAP_HEADING_MIN_M,
  MAP_STOP_ICON_ZOOM,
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
import { directionsOf } from '../logic/direction';
import { bearingDeg, distanceKm, LatLng } from '../logic/geo';
import { isHexColor, operatorOf, plateTextColor } from '../logic/plate';
import { crowdLevel } from '../logic/vehicles';
import { useTheme } from '../theme/ThemeContext';
import { Corridor, CrowdStatus, Stop, Vehicle } from '../types/transit';

export type MapSelection = { kind: 'bus' | 'stop'; id: string } | null;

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
}

/** Server text goes into marker HTML, so it is escaped first. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function buildHtml(dark: boolean, stopIcon: string): string {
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
.bus{display:flex;align-items:center;gap:4px;padding:3px 6px 3px 3px;border-radius:999px;background:${dark ? '#141C2E' : '#FFFFFF'};border:1px solid ${dark ? '#26324A' : '#D9DFEA'};box-shadow:0 1px 4px rgba(0,0,0,.3);white-space:nowrap;transform:translate(-50%,-50%);position:absolute;}
.bus.sel{border:2px solid ${dark ? '#7AA2FF' : '#1D4FC4'};}
.bus.dim{opacity:.45;}
.code{font:600 12px/16px sans-serif;padding:2px 8px;border-radius:999px;}
.bus svg{width:24px;height:24px;display:block;}
.dir{display:block;width:14px;height:14px;margin-left:-2px;}
.dir svg{width:14px;height:14px;}
.stop{width:32px;height:32px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:${dark ? '#141C2E' : '#FFFFFF'};border:1px solid ${dark ? '#26324A' : '#D9DFEA'};box-shadow:0 1px 3px rgba(0,0,0,.25);transform:translate(-50%,-50%);position:absolute;}
.stop.sel{border:2px solid ${dark ? '#7AA2FF' : '#1D4FC4'};}
.stop svg{width:24px;height:24px;display:block;}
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
var routes=L.layerGroup().addTo(map),stops=L.layerGroup().addTo(map),buses=L.layerGroup().addTo(map),me=L.layerGroup().addTo(map);
var fitted=false,atUser=false,lastFit='',stopData=[],stopSel=null;
var STOP_ICON=${JSON.stringify(stopIcon)};
function drawStops(){stops.clearLayers();var big=map.getZoom()>=${MAP_STOP_ICON_ZOOM};
 stopData.forEach(function(s){var sel=stopSel===s.id,m;
  if(big){m=L.marker([s.lat,s.lng],{icon:L.divIcon({className:'',html:'<div class="stop'+(sel?' sel':'')+'">'+STOP_ICON+'</div>',iconSize:[0,0]}),zIndexOffset:sel?900:-100,keyboard:false});}
  else{m=L.circleMarker([s.lat,s.lng],{radius:sel?9:5,color:'${dark ? '#E8EEFF' : '#0F1A33'}',weight:sel?3:2,fillColor:'${dark ? '#141C2E' : '#FFFFFF'}',fillOpacity:1});}
  m.on('click',function(e){L.DomEvent.stopPropagation(e);post({kind:'stop',id:s.id});});m.addTo(stops);});}
map.on('zoomend',drawStops);
function post(m){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify(m));}}
map.on('click',function(){post({kind:null});});
function decode(str){var i=0,lat=0,lng=0,out=[];while(i<str.length){var b,s=0,r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lat+=(r&1)?~(r>>1):(r>>1);s=0;r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lng+=(r&1)?~(r>>1):(r>>1);out.push([lat/1e5,lng/1e5]);}return out;}
window.centerOn=function(lat,lng){map.setView([lat,lng],16);};
window.update=function(p){
 routes.clearLayers();stops.clearLayers();buses.clearLayers();me.clearLayers();
 var bounds=[];
 (p.corridors||[]).forEach(function(c){if(!c.polyline)return;var pts=decode(c.polyline);if(pts.length<2)return;
  L.polyline(pts,{color:c.color,weight:c.dim?3:4,opacity:c.dim?0.35:0.9,interactive:false}).addTo(routes);
  if(!c.dim){bounds.push(pts[0]);bounds.push(pts[pts.length-1]);pts.forEach(function(q,i){if(i%10===0)bounds.push(q);});}});
 stopData=p.stops||[];stopSel=p.sel&&p.sel.kind==='stop'?p.sel.id:null;
 stopData.forEach(function(s){bounds.push([s.lat,s.lng]);});drawStops();
 (p.buses||[]).forEach(function(v){var sel=p.sel&&p.sel.kind==='bus'&&p.sel.id===v.id;
  var html='<div class="bus'+(sel?' sel':'')+(v.dim?' dim':'')+'"><span class="code" style="background:'+v.fill+';color:'+v.text+'">'+v.label+'</span>'+v.icon+(v.heading===null?'':'<span class="dir" style="transform:rotate('+v.heading+'deg)"><svg viewBox="0 0 16 16"><path d="M8 1L14 15L8 11L2 15Z" fill="'+v.arrow+'"/></svg></span>')+'</div>';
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

/** OpenFreeMap base map with corridor lines, stops and bus markers (white pill + plate + passenger icon). */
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
  },
  ref
) {
  const { c, scheme } = useTheme();
  const webRef = useRef<WebView>(null);
  const ready = useRef(false);
  const html = useMemo(() => buildHtml(scheme === 'dark', svgData.halte[scheme]), [scheme]);
  const corridorById = useMemo(() => new Map(corridors.map((k) => [k.id, k])), [corridors]);
  const stopById = useMemo(() => new Map(stops.map((s) => [s.id, s])), [stops]);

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
          // Direction of travel: towards the next stop. Unknown when the next stop is empty.
          const next = v.expand?.next_stop ?? (v.next_stop ? stopById.get(v.next_stop) : undefined);
          const heading =
            next && distanceKm(v, next) * 1000 >= MAP_HEADING_MIN_M ? Math.round(bearingDeg(v, next)) : null;
          // No crowding icon for an off-route bus: the model value means nothing there.
          const icon = v.off_route
            ? ''
            : svgData[level === 'RED' ? 'penumpang-padat' : level === 'YELLOW' ? 'penumpang-sedang' : 'penumpang-longgar'][scheme];
          return {
            id: v.id,
            lat: v.latitude,
            lng: v.longitude,
            label: escapeHtml(busLabel === 'plate' ? v.plate_number : `${operatorOf(k)} ${k?.code ?? ''}`.trim()),
            heading,
            arrow: c.text,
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
    stopById,
    bottomInset,
    topInset,
    startAtUser,
    busLabel,
    fitKey,
    levelOf,
    c,
    scheme,
  ]);

  const push = () => {
    if (!ready.current) return;
    webRef.current?.injectJavaScript(`window.update&&window.update(${JSON.stringify(payload)});true;`);
  };

  useEffect(push, [payload]);

  useImperativeHandle(ref, () => ({
    centerOn: (point) =>
      webRef.current?.injectJavaScript(`window.centerOn&&window.centerOn(${point.latitude},${point.longitude});true;`),
  }));

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as { kind: 'bus' | 'stop' | 'ready' | null; id?: string };
      if (msg.kind === 'ready') {
        ready.current = true;
        push();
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
