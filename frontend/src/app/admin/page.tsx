'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { contentApi } from '@/lib/api';
import { FileText, Image, Edit, Plus, ExternalLink } from 'lucide-react';

export default function AdminDashboard() {
  const [contentCount, setContentCount] = useState(0);
  const [galleryCount, setGalleryCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    contentApi.getAllAuth()
      .then(data => {
        setContentCount(data.content?.length || 0);
        setGalleryCount(data.gallery?.length || 0);
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Site Yönetim Paneli</h1>
        <p className="text-gray-500 text-sm mt-1">Web sitesi içeriğini buradan yönetebilirsiniz.</p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <FileText className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{contentCount}</p>
              <p className="text-sm text-gray-500">İçerik Öğesi</p>
            </div>
          </div>
          <Link href="/admin/content" className="text-sm text-blue-600 hover:underline flex items-center gap-1">
            Düzenle <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
              <Image className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{galleryCount}</p>
              <p className="text-sm text-gray-500">Galeri Resmi</p>
            </div>
          </div>
          <Link href="/admin/gallery" className="text-sm text-green-600 hover:underline flex items-center gap-1">
            Yönet <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Hızlı İşlemler</h2>
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/admin/content"
            className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-primary-300 hover:bg-primary-50 transition-all"
          >
            <Edit className="w-5 h-5 text-primary-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">İçerik Düzenle</p>
              <p className="text-xs text-gray-500">Hero, hakkımızda, iletişim</p>
            </div>
          </Link>
          <Link
            href="/admin/gallery"
            className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-green-300 hover:bg-green-50 transition-all"
          >
            <Plus className="w-5 h-5 text-green-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">Resim Ekle</p>
              <p className="text-xs text-gray-500">Galeriye yeni resim ekle</p>
            </div>
          </Link>
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-gray-300 hover:bg-gray-50 transition-all"
          >
            <ExternalLink className="w-5 h-5 text-gray-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">Siteyi Görüntüle</p>
              <p className="text-xs text-gray-500">Public website</p>
            </div>
          </Link>
          <Link
            href="/shelter/dashboard"
            className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-korean-300 hover:bg-korean-50 transition-all"
          >
            <FileText className="w-5 h-5 text-korean-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">Barınak Yönetimi</p>
              <p className="text-xs text-gray-500">Korean shelter app</p>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
