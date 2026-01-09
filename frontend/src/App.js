import React, { useState, useEffect, useRef } from 'react';
import { Car, Users, MapPin, Clock, ArrowRight, Navigation } from 'lucide-react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

const MAPBOX_TOKEN = process.env.REACT_APP_MAPBOX_TOKEN;
mapboxgl.accessToken = MAPBOX_TOKEN;

const API_URL = 'http://localhost:5000/api';

export default function RidePoolingApp() {
  const [userType, setUserType] = useState(null);
  const [rides, setRides] = useState([]);
  const [passengers, setPassengers] = useState([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('');
  const [destination, setDestination] = useState('');
  const [sourceLng, setSourceLng] = useState(null);
  const [sourceLat, setSourceLat] = useState(null);
  const [destLng, setDestLng] = useState(null);
  const [destLat, setDestLat] = useState(null);
  const [time, setTime] = useState('');
  const [submittedTrip, setSubmittedTrip] = useState(null);
  const [matches, setMatches] = useState([]);
  const [showMatches, setShowMatches] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [suggestions, setSuggestions] = useState({ source: [], destination: [] });
  const [showSuggestions, setShowSuggestions] = useState({ source: false, destination: false });
  const [routeInfo, setRouteInfo] = useState(null);
  
  const mapContainer = useRef(null);
  const map = useRef(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const markers = useRef([]);

  useEffect(() => {
    if (!mapContainer.current || map.current || !userType) return;

    try {
      map.current = new mapboxgl.Map({
        container: mapContainer.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [77.5946, 12.9716],
        zoom: 11
      });

      map.current.on('load', () => {
        setMapLoaded(true);
      });

      map.current.addControl(new mapboxgl.NavigationControl(), 'top-right');

    } catch (err) {
      console.error('Map error:', err);
      setError('Map initialization failed.');
    }

    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [userType]);

  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    try {
      const [ridersRes, passengersRes] = await Promise.all([
        fetch(`${API_URL}/riders`),
        fetch(`${API_URL}/passengers`)
      ]);
      
      const ridersData = await ridersRes.json();
      const passengersData = await passengersRes.json();
      
      setRides(ridersData);
      setPassengers(passengersData);
    } catch (err) {
      setError('Failed to fetch data.');
    }
  };

  const clearMarkers = () => {
    markers.current.forEach(marker => marker.remove());
    markers.current = [];
  };

  const searchLocation = async (query, field) => {
    if (query.length < 3) {
      setSuggestions(prev => ({ ...prev, [field]: [] }));
      return;
    }

    try {
      const response = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${MAPBOX_TOKEN}&country=IN&limit=5&proximity=77.5946,12.9716`
      );
      const data = await response.json();
      
      const results = data.features.map(feature => ({
        name: feature.place_name,
        coordinates: feature.center
      }));
      
      setSuggestions(prev => ({ ...prev, [field]: results }));
      setShowSuggestions(prev => ({ ...prev, [field]: true }));
    } catch (err) {
      console.error('Geocoding error:', err);
    }
  };

  const handleNameChange = (e) => setName(e.target.value);
  const handlePhoneChange = (e) => setPhone(e.target.value);
  const handleTimeChange = (e) => setTime(e.target.value);
  
  const handleSourceChange = (e) => {
    setSource(e.target.value);
    searchLocation(e.target.value, 'source');
  };
  
  const handleDestChange = (e) => {
    setDestination(e.target.value);
    searchLocation(e.target.value, 'destination');
  };

  const selectLocation = (field, suggestion) => {
    const [lng, lat] = suggestion.coordinates;
    
    if (field === 'source') {
      setSource(suggestion.name);
      setSourceLng(lng);
      setSourceLat(lat);
    } else {
      setDestination(suggestion.name);
      setDestLng(lng);
      setDestLat(lat);
    }
    
    setShowSuggestions(prev => ({ ...prev, [field]: false }));
    
    if (map.current && mapLoaded) {
      const markerColor = field === 'source' ? '#4F46E5' : '#10B981';
      const fieldLabel = field === 'source' ? 'Your Source' : 'Your Destination';
      
      const marker = new mapboxgl.Marker({ color: markerColor })
        .setLngLat([lng, lat])
        .setPopup(
          new mapboxgl.Popup({ offset: 25 })
            .setHTML(`<strong>${fieldLabel}</strong><br/>${suggestion.name}`)
        )
        .addTo(map.current);
      
      markers.current.push(marker);
      
      map.current.flyTo({
        center: [lng, lat],
        zoom: 13,
        duration: 1500
      });
    }
  };

  useEffect(() => {
    if (sourceLng && destLng && map.current && mapLoaded) {
      drawRoute(sourceLng, sourceLat, destLng, destLat);
    }
  }, [sourceLng, sourceLat, destLng, destLat, mapLoaded]);

  const drawRoute = async (sLng, sLat, dLng, dLat, color = '#4F46E5', routeId = 'main-route') => {
    if (!map.current || !mapLoaded) return;

    try {
      const response = await fetch(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${sLng},${sLat};${dLng},${dLat}?geometries=geojson&access_token=${MAPBOX_TOKEN}`
      );
      const data = await response.json();
      
      if (data.routes && data.routes[0]) {
        const route = data.routes[0].geometry;
        const distance = (data.routes[0].distance / 1000).toFixed(1);
        const duration = Math.round(data.routes[0].duration / 60);
        
        if (routeId === 'main-route') {
          setRouteInfo({ distance, duration });
        }
        
        if (map.current.getLayer(routeId)) {
          map.current.removeLayer(routeId);
        }
        if (map.current.getSource(routeId)) {
          map.current.removeSource(routeId);
        }
        
        map.current.addSource(routeId, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: route
          }
        });
        
        map.current.addLayer({
          id: routeId,
          type: 'line',
          source: routeId,
          layout: {
            'line-join': 'round',
            'line-cap': 'round'
          },
          paint: {
            'line-color': color,
            'line-width': 5,
            'line-opacity': 0.75
          }
        });
        
        const coordinates = route.coordinates;
        const bounds = coordinates.reduce((bounds, coord) => {
          return bounds.extend(coord);
        }, new mapboxgl.LngLatBounds(coordinates[0], coordinates[0]));
        
        map.current.fitBounds(bounds, {
          padding: 80,
          duration: 1500
        });
        
        return route;
      }
    } catch (err) {
      console.error('Route error:', err);
    }
  };

  const findPickupPoint = (riderRouteCoords, passengerSource) => {
    // Find the closest point on rider's route to passenger's source location
    let minDistance = Infinity;
    let pickupPoint = null;
    
    riderRouteCoords.forEach(coord => {
      const distance = Math.sqrt(
        Math.pow(coord[0] - passengerSource[0], 2) + 
        Math.pow(coord[1] - passengerSource[1], 2)
      );
      if (distance < minDistance) {
        minDistance = distance;
        pickupPoint = coord;
      }
    });
    
    return pickupPoint;
  };

  const highlightMatchRoute = async (match) => {
    if (!map.current || !mapLoaded) return;
    
    // Clear all existing route layers and markers except source/dest
    ['your-route', 'match-route', 'pickup-point-layer'].forEach(layerId => {
      if (map.current.getLayer(layerId)) {
        map.current.removeLayer(layerId);
      }
      if (map.current.getSource(layerId)) {
        map.current.removeSource(layerId);
      }
    });
    
    // Remove old pickup markers
    markers.current = markers.current.filter(marker => {
      const element = marker.getElement();
      if (element.style.backgroundColor === 'rgb(245, 158, 11)') {
        marker.remove();
        return false;
      }
      return true;
    });
    
    // Add markers for match's source and destination
    const matchSourceMarker = new mapboxgl.Marker({ color: '#10B981' })
      .setLngLat([match.sourceLng, match.sourceLat])
      .setPopup(new mapboxgl.Popup().setHTML(`<strong>${match.name}'s Source</strong><br/>${match.source}`))
      .addTo(map.current);
    
    const matchDestMarker = new mapboxgl.Marker({ color: '#059669' })
      .setLngLat([match.destLng, match.destLat])
      .setPopup(new mapboxgl.Popup().setHTML(`<strong>${match.name}'s Destination</strong><br/>${match.destination}`))
      .addTo(map.current);
    
    markers.current.push(matchSourceMarker, matchDestMarker);
    
    // Draw your route in blue
    const yourRoute = await drawRoute(sourceLng, sourceLat, destLng, destLat, '#4F46E5', 'your-route');
    
    // Draw match's route in green  
    const matchRoute = await drawRoute(
      match.sourceLng, 
      match.sourceLat, 
      match.destLng, 
      match.destLat, 
      '#10B981', 
      'match-route'
    );
    
    // Find and show pickup point
    if (yourRoute && matchRoute) {
      let pickupPoint;
      
      // If user is rider, pickup is closest point on their route to passenger's source
      // If user is passenger, pickup is closest point on rider's route to their source
      if (userType === 'rider') {
        pickupPoint = findPickupPoint(yourRoute.coordinates, [match.sourceLng, match.sourceLat]);
      } else {
        pickupPoint = findPickupPoint(matchRoute.coordinates, [sourceLng, sourceLat]);
      }
      
      if (pickupPoint) {
        // Create custom HTML marker for pickup point with label
        const el = document.createElement('div');
        el.className = 'pickup-marker';
        el.style.cssText = `
          background-color: #F59E0B;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          border: 4px solid white;
          box-shadow: 0 4px 12px rgba(0,0,0,0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
          cursor: pointer;
        `;
        el.innerHTML = '🚩';
        
        // Add label below marker
        const label = document.createElement('div');
        label.style.cssText = `
          position: absolute;
          top: 45px;
          left: 50%;
          transform: translateX(-50%);
          background: white;
          padding: 6px 12px;
          border-radius: 6px;
          font-weight: bold;
          font-size: 12px;
          white-space: nowrap;
          box-shadow: 0 2px 8px rgba(0,0,0,0.2);
          color: #F59E0B;
          border: 2px solid #F59E0B;
        `;
        label.textContent = 'PICKUP POINT';
        el.appendChild(label);
        
        const pickupMarker = new mapboxgl.Marker({ element: el })
          .setLngLat(pickupPoint)
          .setPopup(
            new mapboxgl.Popup({ offset: 25, className: 'pickup-popup' })
              .setHTML(`
                <div style="padding: 8px;">
                  <strong style="font-size: 16px; color: #F59E0B;">🚩 Suggested Pickup Point</strong>
                  <p style="margin: 8px 0 4px 0; font-size: 13px;">Meet <strong>${match.name}</strong> here</p>
                  <p style="margin: 0; font-size: 12px; color: #666;">Optimal location between both routes</p>
                </div>
              `)
          )
          .addTo(map.current);
        
        // Show popup immediately
        pickupMarker.togglePopup();
        
        markers.current.push(pickupMarker);
        
        // Fit bounds to show all routes and markers
        const allCoords = [
          [sourceLng, sourceLat],
          [destLng, destLat],
          [match.sourceLng, match.sourceLat],
          [match.destLng, match.destLat],
          pickupPoint
        ];
        
        const bounds = allCoords.reduce((bounds, coord) => {
          return bounds.extend(coord);
        }, new mapboxgl.LngLatBounds(allCoords[0], allCoords[0]));
        
        map.current.fitBounds(bounds, {
          padding: 100,
          duration: 2000
        });
      }
    }
  };

  const calculateDetour = (source1, dest1, source2, dest2) => {
    const R = 6371;
    const toRad = (deg) => deg * (Math.PI / 180);
    
    // Calculate distance between sources
    const lat1 = toRad(source1.lat);
    const lat2 = toRad(source2.lat);
    const dLat = toRad(source2.lat - source1.lat);
    const dLon = toRad(source2.lng - source1.lng);
    
    const a1 = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    
    const c1 = 2 * Math.atan2(Math.sqrt(a1), Math.sqrt(1-a1));
    const sourceDistance = R * c1;
    
    // Calculate distance between destinations
    const destLat1 = toRad(dest1.lat);
    const destLat2 = toRad(dest2.lat);
    const dDestLat = toRad(dest2.lat - dest1.lat);
    const dDestLon = toRad(dest2.lng - dest1.lng);
    
    const a2 = Math.sin(dDestLat/2) * Math.sin(dDestLat/2) +
              Math.cos(destLat1) * Math.cos(destLat2) *
              Math.sin(dDestLon/2) * Math.sin(dDestLon/2);
    
    const c2 = 2 * Math.atan2(Math.sqrt(a2), Math.sqrt(1-a2));
    const destDistance = R * c2;
    
    // Average of both distances
    return ((sourceDistance + destDistance) / 2).toFixed(1);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!sourceLng || !destLng) {
      setError('Please select both locations from dropdown');
      setLoading(false);
      return;
    }

    try {
      const formData = {
        name,
        phone,
        source,
        destination,
        sourceLng,
        sourceLat,
        destLng,
        destLat,
        time
      };

      // Save trip details for display
      setSubmittedTrip({
        name,
        phone,
        source,
        destination,
        time,
        routeInfo
      });

      const endpoint = userType === 'rider' ? 'riders' : 'passengers';
      const response = await fetch(`${API_URL}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (!response.ok) throw new Error('Failed');

      const otherUsers = userType === 'rider' ? passengers : rides;
      const matchesWithDistance = otherUsers
        .filter(user => user.sourceLng && user.destLng)
        .map(user => {
          const detour = calculateDetour(
            { lng: sourceLng, lat: sourceLat },
            { lng: destLng, lat: destLat },
            { lng: user.sourceLng, lat: user.sourceLat },
            { lng: user.destLng, lat: user.destLat }
          );
          return { ...user, detour: parseFloat(detour) };
        })
        .filter(user => user.detour <= 3) // Reduced to 3km for better matches
        .sort((a, b) => a.detour - b.detour);
      
      setMatches(matchesWithDistance);
      setShowMatches(true);

      // Draw all match routes immediately
      if (matchesWithDistance.length > 0) {
        matchesWithDistance.forEach(async (match, index) => {
          await drawRoute(
            match.sourceLng, 
            match.sourceLat, 
            match.destLng, 
            match.destLat, 
            index === 0 ? '#10B981' : '#86EFAC', // First match darker green
            `match-route-${index}`
          );
        });
        
        // Fit map to show all routes
        const allCoords = [
          [sourceLng, sourceLat],
          [destLng, destLat],
          ...matchesWithDistance.flatMap(m => [[m.sourceLng, m.sourceLat], [m.destLng, m.destLat]])
        ];
        
        const bounds = allCoords.reduce((bounds, coord) => {
          return bounds.extend(coord);
        }, new mapboxgl.LngLatBounds(allCoords[0], allCoords[0]));
        
        map.current.fitBounds(bounds, {
          padding: 100,
          duration: 2000
        });
      }

      await fetchAllData();
      
      // Don't reset form - keep for reference
      // Clear only the location selections for new search
      setSourceLng(null);
      setSourceLat(null);
      setDestLng(null);
      setDestLat(null);
      setRouteInfo(null);
      
    } catch (err) {
      setError('Failed to submit.');
    } finally {
      setLoading(false);
    }
  };

  const resetApp = () => {
    setUserType(null);
    setShowMatches(false);
    setMatches([]);
    setError(null);
    setRouteInfo(null);
    setSubmittedTrip(null);
    clearMarkers();
    setName('');
    setPhone('');
    setSource('');
    setDestination('');
    setSourceLng(null);
    setSourceLat(null);
    setDestLng(null);
    setDestLat(null);
    setTime('');
  };

  const isButtonEnabled = name.trim() && phone.trim().length === 10 && time && sourceLng && destLng;

  if (!userType) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full">
          <h1 className="text-4xl font-bold text-center mb-2 text-indigo-600">
            Triprr
          </h1>
          <p className="text-center text-gray-600 mb-8">
            Smart ride sharing with real-time maps
          </p>
          
          <div className="space-y-4">
            <button
              onClick={() => setUserType('rider')}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-6 rounded-xl flex items-center justify-center gap-3 transition-all transform hover:scale-105 shadow-lg"
            >
              <Car size={32} />
              <div className="text-left">
                <div className="text-xl font-bold">I'm a Rider</div>
                <div className="text-sm opacity-90">I have a vehicle</div>
              </div>
            </button>

            <button
              onClick={() => setUserType('passenger')}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-6 rounded-xl flex items-center justify-center gap-3 transition-all transform hover:scale-105 shadow-lg"
            >
              <Users size={32} />
              <div className="text-left">
                <div className="text-xl font-bold">I'm a Passenger</div>
                <div className="text-sm opacity-90">Looking for a ride</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {userType === 'rider' ? (
                <div className="bg-indigo-100 p-3 rounded-lg">
                  <Car className="text-indigo-600" size={24} />
                </div>
              ) : (
                <div className="bg-emerald-100 p-3 rounded-lg">
                  <Users className="text-emerald-600" size={24} />
                </div>
              )}
              <div>
                <h2 className="text-2xl font-bold">
                  {userType === 'rider' ? 'Rider Mode' : 'Passenger Mode'}
                </h2>
                <p className="text-gray-600 text-sm">
                  Select locations from suggestions
                </p>
              </div>
            </div>
            <button
              onClick={resetApp}
              className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium"
            >
              Change Mode
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-xl font-bold mb-4">Your Trip Details</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={handleNameChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="John Doe"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    📱 Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={handlePhoneChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="9876543210"
                    pattern="[0-9]{10}"
                    maxLength="10"
                  />
                  {phone && phone.length !== 10 && (
                    <p className="text-xs text-red-600 mt-1">Enter valid 10-digit number</p>
                  )}
                </div>

                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <MapPin className="inline mr-1" size={16} />
                    Source
                  </label>
                  <input
                    type="text"
                    value={source}
                    onChange={handleSourceChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Start typing..."
                  />
                  {showSuggestions.source && suggestions.source.length > 0 && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                      {suggestions.source.map((suggestion, index) => (
                        <div
                          key={index}
                          onClick={() => selectLocation('source', suggestion)}
                          className="px-4 py-3 hover:bg-indigo-50 cursor-pointer text-sm border-b last:border-0"
                        >
                          <Navigation size={14} className="inline mr-2 text-indigo-600" />
                          {suggestion.name}
                        </div>
                      ))}
                    </div>
                  )}
                  {sourceLng && (
                    <div className="mt-1 text-xs text-green-600">✓ Location selected</div>
                  )}
                </div>

                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <MapPin className="inline mr-1" size={16} />
                    Destination
                  </label>
                  <input
                    type="text"
                    value={destination}
                    onChange={handleDestChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Start typing..."
                  />
                  {showSuggestions.destination && suggestions.destination.length > 0 && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                      {suggestions.destination.map((suggestion, index) => (
                        <div
                          key={index}
                          onClick={() => selectLocation('destination', suggestion)}
                          className="px-4 py-3 hover:bg-emerald-50 cursor-pointer text-sm border-b last:border-0"
                        >
                          <Navigation size={14} className="inline mr-2 text-emerald-600" />
                          {suggestion.name}
                        </div>
                      ))}
                    </div>
                  )}
                  {destLng && (
                    <div className="mt-1 text-xs text-green-600">✓ Location selected</div>
                  )}
                </div>

                {routeInfo && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                    <div className="text-sm font-medium text-blue-900 mb-1">Your Route:</div>
                    <div className="text-sm text-blue-700">
                      <strong>{routeInfo.distance} km</strong> · <strong>{routeInfo.duration} mins</strong>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Clock className="inline mr-1" size={16} />
                    Departure Time
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={handleTimeChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={!isButtonEnabled || loading}
                  className={`w-full py-3 rounded-lg text-white font-bold transition-all ${
                    !isButtonEnabled || loading
                      ? 'bg-gray-400 cursor-not-allowed'
                      : userType === 'rider'
                      ? 'bg-indigo-600 hover:bg-indigo-700 shadow-lg'
                      : 'bg-emerald-600 hover:bg-emerald-700 shadow-lg'
                  }`}
                >
                  {loading ? 'Finding...' : 'Find Matches'}
                </button>
                
                {!isButtonEnabled && (
                  <p className="text-xs text-orange-600 text-center">
                    {!name.trim() ? '⚠️ Enter name' : 
                     phone.length !== 10 ? '⚠️ Enter valid 10-digit mobile' :
                     !time ? '⚠️ Set departure time' :
                     !sourceLng || !destLng ? '⚠️ Select both locations from dropdown' : ''}
                  </p>
                )}
              </div>
            </div>

            {submittedTrip && (
              <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl shadow-lg p-6 border-2 border-indigo-200">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-lg font-bold text-indigo-900">✓ Your Trip</h3>
                  <div className="text-xs bg-indigo-200 text-indigo-800 px-2 py-1 rounded font-semibold">
                    {userType === 'rider' ? 'DRIVER' : 'PASSENGER'}
                  </div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Name:</span>
                    <span className="font-semibold">{submittedTrip.name}</span>
                  </div>
                  <div className="flex justify-between items-center bg-white rounded p-2">
                    <span className="text-gray-600">Mobile:</span>
                    <a href={`tel:${submittedTrip.phone}`} className="font-bold text-indigo-700 hover:text-indigo-900">
                      📱 {submittedTrip.phone}
                    </a>
                  </div>
                  <div className="bg-white rounded p-2 mt-2">
                    <div className="text-xs text-gray-500 mb-1">From:</div>
                    <div className="font-medium text-sm text-indigo-900">{submittedTrip.source}</div>
                  </div>
                  <div className="bg-white rounded p-2">
                    <div className="text-xs text-gray-500 mb-1">To:</div>
                    <div className="font-medium text-sm text-indigo-900">{submittedTrip.destination}</div>
                  </div>
                  {submittedTrip.routeInfo && (
                    <div className="bg-blue-100 rounded p-2 mt-2">
                      <div className="font-bold text-blue-900 text-center">
                        🚗 {submittedTrip.routeInfo.distance} km · ⏱️ {submittedTrip.routeInfo.duration} mins
                      </div>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-indigo-200">
                    <span className="text-gray-600">Departure:</span>
                    <span className="font-bold text-indigo-700">🕒 {submittedTrip.time}</span>
                  </div>
                </div>
              </div>
            )}

            {showMatches && (
              <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-xl font-bold mb-4">
                  {matches.length > 0 
                    ? `${matches.length} Match${matches.length > 1 ? 'es' : ''}!` 
                    : 'No Matches'}
                </h3>
                
                {matches.length === 0 ? (
                  <p className="text-gray-500 text-sm">No nearby matches</p>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {matches.map((match) => (
                      <div
                        key={match.id}
                        className="border-2 border-gray-200 rounded-lg p-4 hover:border-indigo-300 transition-all"
                      >
                        <div className="flex justify-between mb-2">
                          <div className="font-bold text-lg">{match.name}</div>
                          <div className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm font-bold">
                            {match.detour} km
                          </div>
                        </div>
                        
                        {/* Contact Info - Highlighted */}
                        <div className="bg-amber-50 border-2 border-amber-400 rounded-lg p-3 mb-3">
                          <div className="text-amber-900 font-bold text-sm mb-1">📞 CONTACT</div>
                          <a 
                            href={`tel:${match.phone}`}
                            className="text-lg font-bold text-amber-700 hover:text-amber-900"
                          >
                            {match.phone}
                          </a>
                        </div>
                        
                        <div className="space-y-1 text-sm text-gray-600 mb-3">
                          <div className="flex items-center gap-2">
                            <MapPin size={14} />
                            <span className="truncate">{match.source}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <ArrowRight size={14} />
                            <span className="truncate">{match.destination}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock size={14} />
                            {match.time}
                          </div>
                        </div>
                        
                        <button 
                          onClick={() => highlightMatchRoute(match)}
                          className="w-full bg-indigo-600 text-white py-2 rounded-lg font-medium hover:bg-indigo-700 transition-all"
                        >
                          📍 View Route on Map
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow-lg overflow-hidden">
              <div className="p-4 border-b">
                <h3 className="text-xl font-bold">Interactive Route Map</h3>
              </div>
              
              <div 
                ref={mapContainer} 
                style={{ height: '700px' }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}