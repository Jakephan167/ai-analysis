'use client'

import { useEffect, useState } from 'react'
import { Badge, Button, Card, CardContent, CardHeader, Input, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui'
import { useAppStore } from '@/store'
import UploadTab from '@/components/upload/UploadTab'
import ConfigureTab from '@/components/config/ConfigureTab'
import RankingTab from '@/components/ranking/RankingTab'
import VideoTaggingTab from '@/components/video-tagging/VideoTaggingTab'
import DataChatWindow from '@/components/chat/DataChatWindow'

export default function Page() {
  const [tab, setTab] = useState('upload')
  const hydrate = useAppStore((s) => s.hydrate)
  useEffect(() => { hydrate() }, [hydrate])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">anh's AI</h1>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="upload" active={tab==='upload'} onClick={setTab}>Upload</TabsTrigger>
          <TabsTrigger value="configure" active={tab==='configure'} onClick={setTab}>Configure</TabsTrigger>
          <TabsTrigger value="ranking" active={tab==='ranking'} onClick={setTab}>Ranking</TabsTrigger>
          <TabsTrigger value="video-tagging" active={tab==='video-tagging'} onClick={setTab}>Video Tagging</TabsTrigger>
        </TabsList>
        <TabsContent hidden={tab!=='upload'}>
          <UploadTab onNext={() => setTab('configure')} />
        </TabsContent>
        <TabsContent hidden={tab!=='configure'}>
          <ConfigureTab onNext={() => setTab('ranking')} />
        </TabsContent>
        <TabsContent hidden={tab!=='ranking'}>
          <RankingTab />
        </TabsContent>
        <TabsContent hidden={tab!=='video-tagging'}>
          <VideoTaggingTab />
        </TabsContent>
      </Tabs>
      <DataChatWindow />
    </div>
  )
}


