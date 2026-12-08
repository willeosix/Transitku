import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView, WebViewMessageEvent, WebViewProps } from 'react-native-webview';

const MapWebView = WebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebView> }>;
import { BANDUNG_CENTER, MAP_FIT_MAX_ZOOM, MAP_STOP_MARKER_LIMIT, MAP_USER_ZOOM } from '../config/constants';
import { svgData } from '../icons/svgData';
import { LatLng } from '../logic/geo';
import { isHexColor, operatorOf, plateTextColor } from '../logic/plate';
import { crowdLevel } from '../logic/vehicles';
import { useTheme } from '../theme/ThemeContext';
import { Corridor, Stop, Vehicle } from '../types/transit';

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
}

function buildHtml(dark: boolean): string {
  const tileFilter = dark ? 'filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9);' : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>
html,body,#map{margin:0;padding:0;width:100%;height:100%;background:${dark ? '#141C2E' : '#E8ECF2'};font-family:sans-serif;}
.leaflet-tile-pane{${tileFilter}}
.leaflet-control-attribution{font-size:11px!important;background:${dark ? 'rgba(20,28,46,.85)' : 'rgba(255,255,255,.85)'}!important;color:${dark ? '#A3ADC2' : '#5B6478'}!important;}
.leaflet-control-attribution a{color:inherit!important;}
.bus{display:flex;align-items:center;gap:4px;padding:3px 6px 3px 3px;border-radius:999px;background:${dark ? '#141C2E' : '#FFFFFF'};border:1px solid ${dark ? '#26324A' : '#D9DFEA'};box-shadow:0 1px 4px rgba(0,0,0,.3);white-space:nowrap;transform:translate(-50%,-50%);position:absolute;}
.bus.sel{border:2px solid ${dark ? '#7AA2FF' : '#1D4FC4'};}
.bus.dim{opacity:.45;}
.code{font:600 12px/16px sans-serif;padding:2px 8px;border-radius:999px;}
.bus svg{width:24px;height:24px;display:block;}
.me{width:14px;height:14px;border-radius:50%;background:${dark ? '#7AA2FF' : '#1D4FC4'};border:2px solid #fff;box-shadow:0 0 0 6px rgba(29,79,196,.25);transform:translate(-50%,-50%);position:absolute;}
</style></head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var map=L.map('map',{zoomControl:false,attributionControl:true}).setView([${BANDUNG_CENTER.latitude},${BANDUNG_CENTER.longitude}],12);
map.attributionControl.setPrefix(false);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
var routes=L.layerGroup().addTo(map),stops=L.layerGroup().addTo(map),buses=L.layerGroup().addTo(map),me=L.layerGroup().addTo(map);
var fitted=false,atUser=false;
function post(m){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify(m));}}
map.on('click',function(){post({kind:null});});
function decode(str){var i=0,lat=0,lng=0,out=[];while(i<str.length){var b,s=0,r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lat+=(r&1)?~(r>>1):(r>>1);s=0;r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lng+=(r&1)?~(r>>1):(r>>1);out.push([lat/1e5,lng/1e5]);}return out;}
window.centerOn=function(lat,lng){map.setView([lat,lng],16);};
window.update=function(p){
 routes.clearLayers();stops.clearLayers();buses.clearLayers();me.clearLayers();
 var bounds=[];
 (p.corridors||[]).forEach(function(c){if(!c.polyline)return;var pts=decode(c.polyline);if(pts.length<2)return;
  L.polyline(pts,{color:c.color,weight:c.dim?3:5,opacity:c.dim?0.35:0.9,interactive:false}).addTo(routes);
  if(!c.dim){bounds.push(pts[0]);bounds.push(pts[pts.length-1]);pts.forEach(function(q,i){if(i%10===0)bounds.push(q);});}});
 (p.stops||[]).forEach(function(s){var sel=p.sel&&p.sel.kind==='stop'&&p.sel.id===s.id;
  var m=L.circleMarker([s.lat,s.lng],{radius:sel?9:5,color:'${dark ? '#E8EEFF' : '#0F1A33'}',weight:sel?3:2,fillColor:'${dark ? '#141C2E' : '#FFFFFF'}',fillOpacity:1});
  m.on('click',function(e){L.DomEvent.stopPropagation(e);post({kind:'stop',id:s.id});});m.addTo(stops);bounds.push([s.lat,s.lng]);});
 (p.buses||[]).forEach(function(v){var sel=p.sel&&p.sel.kind==='bus'&&p.sel.id===v.id;
  var html='<div class="bus'+(sel?' sel':'')+(v.dim?' dim':'')+'"><span class="code" style="background:'+v.fill+';color:'+v.text+'">'+v.label+'</span>'+v.icon+'</div>';
  var m=L.marker([v.lat,v.lng],{icon:L.divIcon({className:'',html:html,iconSize:[0,0]}),zIndexOffset:sel?1000:0,keyboard:false});
  m.on('click',function(e){L.DomEvent.stopPropagation(e);post({kind:'bus',id:v.id});});m.addTo(buses);if(!v.dim)bounds.push([v.lat,v.lng]);});
 if(p.user){L.marker([p.user.latitude,p.user.longitude],{icon:L.divIcon({className:'',html:'<div class="me"></div>',iconSize:[0,0]}),interactive:false}).addTo(me);}
 if(p.startAtUser&&p.user&&!atUser){map.setView([p.user.latitude,p.user.longitude],${MAP_USER_ZOOM},{animate:false});map.panBy([0,(p.bottom||0)/2],{animate:false});atUser=true;fitted=true;}
 if(!fitted&&bounds.length>0){map.fitBounds(bounds,{paddingTopLeft:[16,16+(p.top||0)],paddingBottomRight:[16,16+(p.bottom||0)],maxZoom:${MAP_FIT_MAX_ZOOM}});fitted=true;}
};
post({kind:'ready'});
</script></body></html>`;
}

/** OSM map with corridor lines, stops and bus markers (white pill + plate + passenger icon). */
export const LiveMap = forwardRef<LiveMapHandle, LiveMapProps>(function LiveMap(
  { corridors, stops = [], vehicles = [], user, selection, focusCorridorId, onSelect, label, style, bottomInset = 0, topInset = 0, startAtUser = false },
  ref
) {
  const { c, scheme } = useTheme();
  const webRef = useRef<WebView>(null);
  const ready = useRef(false);
  const html = useMemo(() => buildHtml(scheme === 'dark'), [scheme]);
  const corridorById = useMemo(() => new Map(corridors.map((k) => [k.id, k])), [corridors]);

  const payload = useMemo(() => {
    const fillOf = (k?: Corridor) =>
      operatorOf(k) === 'TMB' ? c.tmbPlate : isHexColor(k?.color) ? k!.color! : c.primary;
    return {
      bottom: bottomInset,
      top: topInset,
      startAtUser,
      sel: selection,
      user: user ?? null,
      corridors: corridors.map((k) => ({
        polyline: k.polyline ?? '',
        color: fillOf(k),
        dim: Boolean(focusCorridorId && k.id !== focusCorridorId),
      })),
      stops: stops.slice(0, MAP_STOP_MARKER_LIMIT).map((s) => ({ id: s.id, lat: s.latitude, lng: s.longitude })),
      buses: vehicles
        .filter((v) => Number.isFinite(v.latitude) && Number.isFinite(v.longitude) && (v.latitude !== 0 || v.longitude !== 0))
        .map((v) => {
          const k = corridorById.get(v.corridor) ?? v.expand?.corridor;
          const fill = fillOf(k);
          const level = crowdLevel(v);
          const icon = svgData[level === 'RED' ? 'penumpang-padat' : level === 'YELLOW' ? 'penumpang-sedang' : 'penumpang-longgar'][scheme];
          return {
            id: v.id,
            lat: v.latitude,
            lng: v.longitude,
            label: `${operatorOf(k)} ${k?.code ?? ''}`.trim(),
            fill,
            text: plateTextColor(fill),
            icon,
            dim: Boolean(focusCorridorId && v.corridor !== focusCorridorId),
          };
        }),
    };
  }, [corridors, stops, vehicles, user, selection, focusCorridorId, corridorById, bottomInset, topInset, startAtUser, c, scheme]);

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
