import { Navigate, Route, Routes } from 'react-router-dom';
import { PwaStatus } from './components/PwaStatus';
import { CameraScreen } from './features/camera/CameraScreen';
import { GalleryScreen } from './features/gallery/GalleryScreen';
import { HomeScreen } from './features/home/HomeScreen';

/** Route table. Every screen lives under src/features/<name>/. */
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/camera" element={<CameraScreen />} />
        <Route path="/photos" element={<GalleryScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {/* Service-worker notices ("Ready to work offline" / "New version ready"). */}
      <PwaStatus />
    </>
  );
}
