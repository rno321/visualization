"use client";

import React from 'react';

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto p-8">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          🚀 Workflow Visualization Dashboard
        </h1>
        <p className="text-lg text-gray-600 mb-8">
          Calendly Event Processing Pipeline
        </p>
        
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-2xl font-semibold mb-4">System Status</h2>
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
              <span>Frontend: Running</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
              <span>Backend: Connecting...</span>
            </div>
          </div>
        </div>

        <div className="mt-8 bg-blue-50 border-l-4 border-blue-400 p-4">
          <div className="flex">
            <div className="ml-3">
              <p className="text-sm text-blue-700">
                <strong>Next Steps:</strong>
                <br />
                1. ✅ Frontend is working
                <br />
                2. 🔄 Testing backend connection
                <br />
                3. 📊 Loading workflow visualization
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
