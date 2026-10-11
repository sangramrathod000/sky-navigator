package com.skynavigator.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.location.GnssStatus;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "GnssStatus",
    permissions = {
        @Permission(
            alias = "location",
            strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }
        )
    }
)
public class GnssPlugin extends Plugin {
    private LocationManager locationManager;
    private GnssStatus.Callback gnssStatusCallback;
    private LocationListener locationListener;
    private boolean isListening = false;

    @Override
    public void load() {
        locationManager = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        if (!hasPermission("location")) {
            requestPermissionForAlias("location", call, "locationCallback");
            return;
        }
        startGnssListening(call);
    }

    @PermissionCallback
    private void locationCallback(PluginCall call) {
        if (hasPermission("location")) {
            startGnssListening(call);
        } else {
            call.reject("Location permission required for GNSS status.");
        }
    }

    @SuppressLint("MissingPermission")
    private void startGnssListening(PluginCall call) {
        if (isListening) {
            call.resolve();
            return;
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                gnssStatusCallback = new GnssStatus.Callback() {
                    @Override
                    public void onStarted() {
                        JSObject ret = new JSObject();
                        ret.put("event", "started");
                        notifyListeners("onStatusChange", ret);
                    }

                    @Override
                    public void onStopped() {
                        JSObject ret = new JSObject();
                        ret.put("event", "stopped");
                        notifyListeners("onStatusChange", ret);
                    }

                    @Override
                    public void onFirstFix(int ttffMillis) {
                        JSObject ret = new JSObject();
                        ret.put("event", "firstFix");
                        ret.put("ttff", ttffMillis);
                        notifyListeners("onStatusChange", ret);
                    }

                    @Override
                    public void onSatelliteStatusChanged(GnssStatus status) {
                        JSObject ret = new JSObject();
                        ret.put("event", "satelliteStatus");
                        
                        int count = status.getSatelliteCount();
                        ret.put("satelliteCount", count);

                        JSArray sats = new JSArray();
                        int usedCount = 0;
                        for (int i = 0; i < count; i++) {
                            JSObject sat = new JSObject();
                            sat.put("svid", status.getSvid(i));
                            sat.put("constellation", getConstellationName(status.getConstellationType(i)));
                            sat.put("elevation", status.getElevationDegrees(i));
                            sat.put("azimuth", status.getAzimuthDegrees(i));
                            sat.put("snr", status.getCn0DbHz(i));
                            
                            boolean used = status.usedInFix(i);
                            sat.put("usedInFix", used);
                            if (used) {
                                usedCount++;
                            }
                            sats.put(sat);
                        }
                        ret.put("satellites", sats);
                        ret.put("usedInFixCount", usedCount);
                        notifyListeners("onSatelliteStatus", ret);
                    }
                };

                locationManager.registerGnssStatusCallback(gnssStatusCallback, null);
            }

            locationListener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    JSObject ret = new JSObject();
                    ret.put("latitude", location.getLatitude());
                    ret.put("longitude", location.getLongitude());
                    ret.put("accuracy", location.getAccuracy());
                    ret.put("altitude", location.hasAltitude() ? location.getAltitude() : null);
                    ret.put("speed", location.hasSpeed() ? location.getSpeed() : null);
                    ret.put("bearing", location.hasBearing() ? location.getBearing() : null);
                    notifyListeners("onLocation", ret);
                }

                @Override
                public void onStatusChanged(String provider, int status, Bundle extras) {}
                @Override
                public void onProviderEnabled(String provider) {}
                @Override
                public void onProviderDisabled(String provider) {}
            };

            // Request updates every 1000ms (1 second)
            locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, locationListener);

            isListening = true;
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to register GNSS listeners: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        if (!isListening) {
            call.resolve();
            return;
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && gnssStatusCallback != null) {
                locationManager.unregisterGnssStatusCallback(gnssStatusCallback);
            }
            if (locationListener != null) {
                locationManager.removeUpdates(locationListener);
            }
            isListening = false;
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to unregister GNSS listeners: " + e.getMessage());
        }
    }

    private String getConstellationName(int type) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            switch (type) {
                case GnssStatus.CONSTELLATION_GPS: return "GPS";
                case GnssStatus.CONSTELLATION_GLONASS: return "GLONASS";
                case GnssStatus.CONSTELLATION_GALILEO: return "Galileo";
                case GnssStatus.CONSTELLATION_BEIDOU: return "BeiDou";
                case GnssStatus.CONSTELLATION_QZSS: return "QZSS";
                case GnssStatus.CONSTELLATION_SBAS: return "SBAS";
                case GnssStatus.CONSTELLATION_IRNSS: return "NavIC";
                default: return "Unknown";
            }
        }
        return "Unknown";
    }
}
