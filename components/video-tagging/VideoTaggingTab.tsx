'use client'
import React, { useState, useRef, useMemo } from 'react'
import { Badge, Button, Card, CardContent, CardHeader } from '@/components/ui'
import { Upload, X, Loader2 } from 'lucide-react'
import { useAppStore } from '@/store'
import { matchCreativesWithVideos, type MatchResult } from '@/lib/utils'

interface VideoAnalysis {
  first3Seconds?: string
  visual: string
  sceneByScene: Array<{
    time: string
    shotType: string
    focus: string
    brandingPresence: string
    visualAudio: string
    hookStrength: string
    keywordTags: string[]
  }>
  globalTags: Record<string, string>
  additionalInsights: Record<string, string[]>
}

interface VideoItem {
  id: string
  file: File
  url: string
  analysis: VideoAnalysis | null
  isAnalyzing: boolean
  error: string | null
}

export default function VideoTaggingTab(): JSX.Element {
  const [videos, setVideos] = useState<VideoItem[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [insights, setInsights] = useState<string>('')
  const [isGeneratingInsights, setIsGeneratingInsights] = useState(false)
  const { mappedRows, videos: storeVideos, addVideo: addStoreVideo, removeVideo: removeStoreVideo } = useAppStore()
  
  // Note: We don't sync videos back from store because File objects can't be stored/restored
  // Store is only used for metadata (matching with creatives). Real File objects stay in local state.
  
  // Calculate matches with creatives
  const matches = useMemo(() => {
    if (videos.length === 0 || mappedRows.length === 0) return []
    const creativeIds = mappedRows.map(r => r.creative_id)
    const videoData = videos.map(v => ({ id: v.id, fileName: v.file.name }))
    return matchCreativesWithVideos(creativeIds, videoData)
  }, [videos, mappedRows])
  
  // Get matched creative for a video
  const getMatchedCreative = (videoId: string): MatchResult | undefined => {
    return matches.find(m => m.videoId === videoId)
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files) return

    const newVideos: VideoItem[] = Array.from(files).map(file => {
      const id = `${Date.now()}-${Math.random()}`
      const videoItem = {
        id,
        file,
        url: URL.createObjectURL(file),
        analysis: null,
        isAnalyzing: false,
        error: null
      }
      
      // Add to store
      addStoreVideo({
        id,
        fileName: file.name,
        fileSize: file.size,
        url: videoItem.url,
        uploadedAt: Date.now()
      })
      
      return videoItem
    })

    setVideos(prev => [...prev, ...newVideos])
    
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleUpload = () => {
    fileInputRef.current?.click()
  }

  const removeVideo = (id: string) => {
    setVideos(prev => {
      const video = prev.find(v => v.id === id)
      if (video) {
        URL.revokeObjectURL(video.url)
      }
      return prev.filter(v => v.id !== id)
    })
    // Remove from store
    removeStoreVideo(id)
  }

  const analyzeVideo = async (videoId: string) => {
    const video = videos.find(v => v.id === videoId)
    if (!video) return

    // Validate that video.file is actually a File/Blob object
    // Check if it's a proper File or Blob by checking for essential properties
    const file = video.file as any
    if (!file || (typeof file !== 'object') || (!(file instanceof File) && !(file instanceof Blob) && !file.size)) {
      setVideos(prev => prev.map(v => 
        v.id === videoId ? { ...v, isAnalyzing: false, error: 'Invalid video file. Please re-upload the video.' } : v
      ))
      return
    }

    setVideos(prev => prev.map(v => 
      v.id === videoId ? { ...v, isAnalyzing: true, error: null } : v
    ))

    try {
      const reader = new FileReader()
      const base64Video = await new Promise<string>((resolve, reject) => {
        reader.onloadend = () => {
          const result = reader.result as string
          const base64Data = result.split(',')[1] || ''
          resolve(base64Data)
        }
        reader.onerror = reject
        // Use the validated file object
        reader.readAsDataURL(file as Blob)
      })

      const mimeType = (file as File).type || 'video/mp4'

      const prompt = `Analyze the attached video file using the complete, 3-part creative review and tagging system defined below. Generate the output *exactly* in this structured format. Analyze all content and visual elements, including on-screen text and background details.

**FIRST 3 SECONDS ANALYSIS** - Analyze what happens in the first 3 seconds of the video separately. Describe: What's the opening hook? What's the first visual? What's the first thing said or shown? What emotion or action is triggered? Is it attention-grabbing? This should be a detailed analysis of just the first 3 seconds.

Visual - After analyzing the first 3 seconds, describe in detail what is visually happening in the FULL video, including key elements, actions, colors, and branding. What the creator says in the script, is it a good hook/script. Note the style, tone, and any notable creative techniques being used. Give on point and human feel answer, don't add the intro for the answer, not AI-generated, don't add the text like No worries, here's a detailed description of the video!, goes straight to the analysis

**1. Scene-by-Scene Tags**

*(Create a table with timestamps every 3-5 seconds using the following columns and populate the **Keyword Tags** only with relevant tags from the full list (e.g., problem, solution, demo, free, deal, testimonial, transformation).)*

Return as JSON array with objects containing: time, shotType, focus, brandingPresence, visualAudio, hookStrength, keywordTags (array)

**2. Global Tags (Overall Video Summary)**

Return as JSON object with keys:
emotion, tone_style, creator_gender, camera, editing, audio, CTA_presence, CTA_type, hook_type, hook_retention_potential, visual_interest_score, brand_memorability, brand_name, product_category, value_proposition, likely_use_case

IMPORTANT: For CTA_presence and CTA_type, only include these fields if a Call-To-Action is actually present in the video. If no CTA is detected, omit these fields entirely from the globalTags object.

**3. Additional Insight Tags (Semantic + Marketing Cues)**

Return as JSON object with arrays for: offer_keywords, urgency_scarcity, social_proof, call_to_action, core_value_benefit, emotional_triggers, content_angle, brand_mention_frequency, action_verbs

Return ONLY valid JSON in this format:
{
  "first3Seconds": "detailed analysis of the first 3 seconds here",
  "visual": "full video description here",
  "sceneByScene": [...],
  "globalTags": {...},
  "additionalInsights": {...}
}`

      // Simple single request - like it used to work before
      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY || ''
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: mimeType,
                  data: base64Video
                }
              }
            ]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096,
          }
        })
      })

      if (!response.ok) {
        let errorText = ''
        try {
          const errorData = await response.json()
          errorText = errorData.error?.message || JSON.stringify(errorData)
        } catch {
          errorText = await response.text().catch(() => `HTTP ${response.status}`)
        }
        throw new Error(`HTTP error! status: ${response.status} - ${errorText}`)
      }

      const data = await response.json()

      if (data.error) {
        throw new Error(`Gemini API error: ${data.error.message || JSON.stringify(data.error)}`)
      }

      // Success! Parse the analysis
      const analysisText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
      
      let jsonText = analysisText.trim()
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.slice(7)
      }
      if (jsonText.startsWith('```')) {
        jsonText = jsonText.slice(3)
      }
      if (jsonText.endsWith('```')) {
        jsonText = jsonText.slice(0, -3)
      }
      jsonText = jsonText.trim()

      const parsedAnalysis = JSON.parse(jsonText)

      setVideos(prev => prev.map(v => 
        v.id === videoId 
          ? { ...v, analysis: parsedAnalysis as VideoAnalysis, isAnalyzing: false, error: null }
          : v
      ))
    } catch (error) {
      console.error('Video analysis failed:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      
      // Provide specific error messages
      let userMessage = errorMessage
      if (errorMessage.includes('429') || errorMessage.includes('quota') || errorMessage.includes('rate limit')) {
        userMessage = `Rate limit reached (429 error).\n\nThe system has automatically retried with longer delays.\n\nIf this persists:\n1. Check your Gemini API quota at https://ai.google.dev/pricing\n2. Wait 2-3 minutes before trying again\n3. Verify your API key has sufficient quota\n4. Consider upgrading your API plan if needed`
      } else if (errorMessage.includes('401') || errorMessage.includes('403')) {
        userMessage = `Authentication failed (401/403 error).\n\nPlease check:\n1. Your Gemini API key is valid\n2. The API key has proper permissions`
      } else if (errorMessage.includes('503')) {
        userMessage = `Service temporarily unavailable (503 error).\n\nThe Gemini API service is temporarily overloaded.\n\nPlease try again in a few moments.`
      }
      
      setVideos(prev => prev.map(v => 
        v.id === videoId 
          ? { ...v, isAnalyzing: false, error: userMessage }
          : v
      ))
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
  }

  const exportVideoTagsToCSV = () => {
    try {
      const analyzedVideos = videos.filter(v => v.analysis)
      if (analyzedVideos.length === 0) {
        alert('No analyzed videos to export. Please analyze at least one video first.')
        return
      }

      console.log('Exporting', analyzedVideos.length, 'videos to CSV')

      // Format arrays as semicolon-separated strings for CSV
      const formatArray = (arr: any): string => {
        if (!arr) return ''
        if (!Array.isArray(arr)) return String(arr || '')
        if (arr.length === 0) return ''
        return arr.map(item => String(item || '')).join('; ')
      }

      // Escape CSV values properly - ensure we always return a string
      const escapeCSV = (value: any): string => {
        if (value === null || value === undefined) return ''
        
        // Handle arrays
        if (Array.isArray(value)) {
          return formatArray(value)
        }
        
        // Convert to string
        const str = String(value)
        
        // Always wrap in quotes if contains comma, quote, or newline
        if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
          return `"${str.replace(/"/g, '""')}"`
        }
        return str
      }

      // Build comprehensive headers
      const headers = [
        'Video File Name',
        'First 3 Seconds Analysis',
        'Full Video Analysis',
        // Global Tags
        'Emotion',
        'Tone Style',
        'Creator Gender',
        'Camera',
        'Editing',
        'Audio',
        'CTA Presence',
        'CTA Type',
        'Hook Type',
        'Hook Retention Potential',
        'Visual Interest Score',
        'Brand Memorability',
        'Brand Name',
        'Product Category',
        'Value Proposition',
        'Likely Use Case',
        // Marketing Insights
        'Offer Keywords',
        'Urgency Scarcity',
        'Social Proof',
        'Call To Action',
        'Core Value Benefit',
        'Emotional Triggers',
        'Content Angle',
        'Brand Mention Frequency',
        'Action Verbs',
        'Scene Count'
      ]

      // Create CSV rows - ensure all values are strings
      const csvRows: string[] = []
      
      analyzedVideos.forEach(video => {
        const analysis = video.analysis!
        const globalTags = analysis.globalTags || {}
        const insights = analysis.additionalInsights || {}
        
        // Build row array with all values, ensuring they're all strings
        const rowValues: any[] = [
          video.file.name || '',
          analysis.first3Seconds || '',
          analysis.visual || '',
          // Global Tags
          globalTags.emotion || '',
          globalTags.tone_style || '',
          globalTags.creator_gender || '',
          globalTags.camera || '',
          globalTags.editing || '',
          globalTags.audio || '',
          globalTags.CTA_presence || '',
          globalTags.CTA_type || '',
          globalTags.hook_type || '',
          globalTags.hook_retention_potential || '',
          globalTags.visual_interest_score || '',
          globalTags.brand_memorability || '',
          globalTags.brand_name || '',
          globalTags.product_category || '',
          globalTags.value_proposition || '',
          globalTags.likely_use_case || '',
          // Marketing Insights
          formatArray(insights.offer_keywords),
          formatArray(insights.urgency_scarcity),
          formatArray(insights.social_proof),
          formatArray(insights.call_to_action),
          formatArray(insights.core_value_benefit),
          formatArray(insights.emotional_triggers),
          formatArray(insights.content_angle),
          formatArray(insights.brand_mention_frequency),
          formatArray(insights.action_verbs),
          String((analysis.sceneByScene || []).length)
        ]

        // Escape all values and ensure they're strings, then join
        const escapedRow = rowValues.map(val => {
          const escaped = escapeCSV(val)
          return escaped
        }).join(',')

        csvRows.push(escapedRow)
      })

      // Combine headers and rows
      const escapedHeaders = headers.map(h => escapeCSV(h)).join(',')
      const csvContent = [escapedHeaders, ...csvRows].join('\n')

      // Add BOM for Excel compatibility
      const BOM = '\uFEFF'
      const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' })
      
      // Create download link
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `video_ai_tags_${new Date().toISOString().split('T')[0]}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      console.log('CSV exported successfully')
    } catch (error) {
      console.error('CSV export error:', error)
      console.error('Error details:', error instanceof Error ? error.stack : error)
      alert(`Failed to export CSV: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const generateInsights = async () => {
    const analyzedVideos = videos.filter(v => v.analysis)
    if (analyzedVideos.length === 0) {
      alert('Please analyze at least one video before generating insights.')
      return
    }

    setIsGeneratingInsights(true)
    setInsights('Generating insights...')

    try {
      // Format all video analyses into a structured text
      const videoAnalyses = analyzedVideos.map((video, index) => {
        const analysis = video.analysis!
        const globalTags = analysis.globalTags || {}
        const insights = analysis.additionalInsights || {}

        return `**Video ${index + 1}: ${video.file.name}**

First 3 Seconds: ${analysis.first3Seconds || 'N/A'}
Full Video Analysis: ${analysis.visual || 'N/A'}

Global Tags:
- Emotion: ${globalTags.emotion || 'N/A'}
- Tone Style: ${globalTags.tone_style || 'N/A'}
- Creator Gender: ${globalTags.creator_gender || 'N/A'}
- Camera: ${globalTags.camera || 'N/A'}
- Editing: ${globalTags.editing || 'N/A'}
- Audio: ${globalTags.audio || 'N/A'}
- Hook Type: ${globalTags.hook_type || 'N/A'}
- Hook Retention Potential: ${globalTags.hook_retention_potential || 'N/A'}
- Visual Interest Score: ${globalTags.visual_interest_score || 'N/A'}
- Brand Memorability: ${globalTags.brand_memorability || 'N/A'}
- Brand Name: ${globalTags.brand_name || 'N/A'}
- Product Category: ${globalTags.product_category || 'N/A'}
- Value Proposition: ${globalTags.value_proposition || 'N/A'}

Marketing Insights:
- Offer Keywords: ${(insights.offer_keywords || []).join(', ') || 'N/A'}
- Urgency/Scarcity: ${(insights.urgency_scarcity || []).join(', ') || 'N/A'}
- Social Proof: ${(insights.social_proof || []).join(', ') || 'N/A'}
- Call to Action: ${(insights.call_to_action || []).join(', ') || 'N/A'}
- Core Value/Benefit: ${(insights.core_value_benefit || []).join(', ') || 'N/A'}
- Emotional Triggers: ${(insights.emotional_triggers || []).join(', ') || 'N/A'}
- Content Angle: ${(insights.content_angle || []).join(', ') || 'N/A'}
- Action Verbs: ${(insights.action_verbs || []).join(', ') || 'N/A'}

---
`
      }).join('\n')

      const prompt = `Here are the best performing ad + its tagging data. Break it down like a senior creative strategist who has looked at 10,000 tagged creatives.

Don't restate the tags — interpret them.

Tell me:

• what the tags reveal about why this performs

• the emotional + psychological triggers active here

• hidden patterns in hooks, pacing, tones, formats

• what this ad is doing better 

• the #1 high-impact test to run based on tag patterns

Keep it conversational, sharp, and human.

IMPORTANT: Return your response as plain text ONLY. NO markdown formatting, NO headings, NO bold text, NO asterisks, NO hashtags. Just clean, readable text.

Here are the analyzed videos:

${videoAnalyses}`

      // Use OpenAI API for text-only analysis
      const apiKey = process.env.NEXT_PUBLIC_OPENAI_API_KEY || ''
      const url = 'https://api.openai.com/v1/chat/completions'
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o',
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.7,
          max_tokens: 2048
        })
      })

      if (!response.ok) {
        let errorText = ''
        try {
          const errorData = await response.json()
          errorText = errorData.error?.message || JSON.stringify(errorData)
        } catch {
          errorText = await response.text().catch(() => `HTTP ${response.status}`)
        }
        throw new Error(`HTTP error! status: ${response.status} - ${errorText}`)
      }

      const data = await response.json()
      
      if (data.error) {
        throw new Error(`OpenAI API error: ${data.error.message || JSON.stringify(data.error)}`)
      }
      
      const generatedInsights = data.choices?.[0]?.message?.content || 'No insights generated'
      setInsights(generatedInsights)
    } catch (error) {
      console.error('Insights generation failed:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setInsights(`Failed to generate insights: ${errorMessage}`)
    } finally {
      setIsGeneratingInsights(false)
    }
  }

  const getTagColor = (tag: string | number | null | undefined): string => {
    const colors: string[] = [
      'bg-blue-100 text-blue-700 border-blue-300',
      'bg-purple-100 text-purple-700 border-purple-300',
      'bg-green-100 text-green-700 border-green-300',
      'bg-orange-100 text-orange-700 border-orange-300',
      'bg-pink-100 text-pink-700 border-pink-300',
    ]
    // Convert to string and handle edge cases
    const tagStr = String(tag || '')
    if (!tagStr || tagStr.length === 0) {
      return colors[0]!
    }
    const index = Math.abs(tagStr.charCodeAt(0)) % colors.length
    return colors[index] || colors[0]!
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="font-semibold">AI Tagging</div>
            <div className="flex items-center gap-2">
              {videos.filter(v => v.analysis).length > 0 && (
                <>
                  <Button
                    onClick={generateInsights}
                    variant="outline"
                    size="sm"
                    disabled={isGeneratingInsights}
                  >
                    {isGeneratingInsights ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                        Generating...
                      </>
                    ) : (
                      'Generate Insights'
                    )}
                  </Button>
                  <Button
                    onClick={exportVideoTagsToCSV}
                    variant="outline"
                    size="sm"
                  >
                    Export CSV
                  </Button>
                </>
              )}
              {videos.length > 0 && (
                <Button
                  onClick={() => {
                    videos.forEach(video => {
                      if (!video.analysis && !video.isAnalyzing) {
                        analyzeVideo(video.id)
                      }
                    })
                  }}
                  variant="outline"
                  size="sm"
                >
                  Analyze All
                </Button>
              )}
              <Button onClick={handleUpload} size="sm">Upload Videos</Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
          
          {videos.length === 0 ? (
            <div className="border-2 border-dashed rounded-xl p-12 text-center">
              <Upload className="mx-auto h-12 w-12 text-muted-foreground" />
              <p className="text-sm text-muted-foreground mt-4 mb-2">Upload video files to analyze</p>
              <Button onClick={handleUpload}>Choose Videos</Button>
            </div>
          ) : (
            <div className="grid gap-4">
              {videos.map(video => (
                <Card key={video.id} className="overflow-hidden">
                  <CardContent className="p-0">
                    {/* Video Header */}
                    <div className="bg-gradient-to-r from-purple-100 to-blue-100 p-6">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-lg font-semibold text-gray-900">
                              {video.file.name}
                            </h3>
                            {(() => {
                              const match = getMatchedCreative(video.id)
                              if (match) {
                                return (
                                  <Badge className="bg-blue-100 text-blue-700 border-blue-300">
                                    Matched: {match.creativeId} ({Math.round(match.similarity * 100)}%)
                                  </Badge>
                                )
                              }
                              return null
                            })()}
                          </div>
                          <p className="text-sm text-gray-600 mb-4">
                            {formatFileSize(video.file.size)}
                          </p>
                          
                          {/* Video Preview */}
                          <video
                            src={video.url}
                            controls
                            className="w-full rounded-lg max-h-96 object-contain bg-black"
                          />
                        </div>
                        <div className="flex items-center gap-2 ml-4">
                          {video.analysis && (
                            <Badge className="bg-green-100 text-green-700 border-green-300">
                              Analyzed
                            </Badge>
                          )}
                          {video.isAnalyzing && (
                            <Badge className="border-blue-300">
                              <Loader2 className="h-3 w-3 animate-spin mr-1" />
                              Analyzing
                            </Badge>
                          )}
                          {!video.analysis && !video.isAnalyzing && (
                            <Button
                              size="sm"
                              onClick={() => analyzeVideo(video.id)}
                            >
                              Analyze
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => removeVideo(video.id)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Video Analysis */}
                    {video.analysis && (
                      <div className="p-6 space-y-6 overflow-visible">
                        {/* First 3 Seconds Analysis */}
                        {video.analysis.first3Seconds && (
                          <div>
                            <h4 className="text-sm font-semibold text-gray-700 mb-2">First 3 Seconds Analysis</h4>
                            <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap break-words">
                              {video.analysis.first3Seconds}
                            </p>
                          </div>
                        )}
                        
                        {/* Visual Analysis - Full Video */}
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">Full Video Analysis</h4>
                          <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap break-words">
                            {video.analysis.visual}
                          </p>
                        </div>

                        {/* Global Tags */}
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-3">Video Tags</h4>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(video.analysis.globalTags).map(([key, value]) => (
                              value && (
                                <Badge 
                                  key={key} 
                                  className={`${getTagColor(value)} border capitalize`}
                                >
                                  {key.replace(/_/g, ' ')}: {value}
                                </Badge>
                              )
                            ))}
                          </div>
                        </div>

                        {/* Additional Insights Tags */}
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-3">Marketing Insights</h4>
                          <div className="space-y-3">
                            {Object.entries(video.analysis.additionalInsights).map(([key, tags]) => (
                              Array.isArray(tags) && tags.length > 0 && (
                                <div key={key}>
                                  <div className="text-xs text-gray-500 mb-2 uppercase">
                                    {key.replace(/_/g, ' ')}
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {tags.map((tag, i) => (
                                      <Badge 
                                        key={i} 
                                        className={`${getTagColor(tag)} border`}
                                      >
                                        {tag}
                                      </Badge>
                                    ))}
                                  </div>
                                </div>
                              )
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {video.error && (
                      <div className="p-6">
                        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                          {video.error}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Insights Card */}
      {(insights || isGeneratingInsights) && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="font-semibold">Creative Insights</div>
              {insights && !isGeneratingInsights && (
                <Button
                  onClick={() => setInsights('')}
                  variant="ghost"
                  size="sm"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isGeneratingInsights ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                <span className="text-sm text-gray-600">Analyzing all videos and generating insights...</span>
              </div>
            ) : (
              <div className="prose max-w-none">
                <pre className="whitespace-pre-wrap text-sm text-gray-700 leading-relaxed font-sans bg-gray-50 p-4 rounded-lg border">
                  {insights}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

