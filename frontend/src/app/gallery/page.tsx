'use client';

import React, { useEffect, useState } from 'react';
import Header from '@/components/public/Header';
import Footer from '@/components/public/Footer';
import { contentApi } from '@/lib/api';
import { GalleryImage } from '@/types';
import { X, ZoomIn } from 'lucide-react';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

export default function GalleryPage() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selected, setSelected] = useState<GalleryImage | null>(null);

  useEffect(() => {
    contentApi.getAll()
      .then(data => setImages(data.gallery || []))
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="min-h-screen">
      <Header />

      {/* Hero */}
      <section className="relative pt-32 pb-20 bg-gradient-to-br from-primary-600 to-primary-800 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl font-bold text-white mb-4">Galeri</h1>
          <p className="text-primary-100 text-lg">Barınaktaki dostlarımızdan güzel kareler</p>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-white" style={{ clipPath: 'ellipse(55% 100% at 50% 100%)' }} />
      </section>

      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          {isLoading ? (
            <LoadingSpinner size="lg" text="Yükleniyor..." className="py-20" />
          ) : images.length === 0 ? (
            <div className="text-center py-20 text-gray-400">
              <p>Henüz galeri görüntüsü yok.</p>
            </div>
          ) : (
            <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
              {images.map(img => (
                <div
                  key={img.id}
                  className="break-inside-avoid cursor-pointer group relative overflow-hidden rounded-xl"
                  onClick={() => setSelected(img)}
                >
                  <img
                    src={img.url}
                    alt={img.caption || ''}
                    className="w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center">
                    <ZoomIn className="text-white opacity-0 group-hover:opacity-100 transition-opacity w-8 h-8" />
                  </div>
                  {img.caption && (
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                      <p className="text-white text-xs">{img.caption}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Lightbox */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <button
            className="absolute top-4 right-4 text-white hover:text-gray-300 p-2"
            onClick={() => setSelected(null)}
          >
            <X className="w-8 h-8" />
          </button>
          <img
            src={selected.url}
            alt={selected.caption || ''}
            className="max-w-full max-h-full object-contain rounded-lg"
            onClick={e => e.stopPropagation()}
          />
          {selected.caption && (
            <p className="absolute bottom-8 text-white text-sm bg-black/50 px-4 py-2 rounded-full">
              {selected.caption}
            </p>
          )}
        </div>
      )}

      <Footer />
    </div>
  );
}
