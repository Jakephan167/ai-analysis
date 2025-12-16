'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import { Button, Card, CardContent } from '@/components/ui'
import { useAppStore } from '@/store'
import { buildCsv } from '@/lib/parsing'
import { scoreRows, computeDerived } from '@/lib/metrics'
import { formatCurrency, formatPercent, formatNumber } from '@/lib/utils'
import { MessageCircle, X, Minimize2, Maximize2, Send, Loader2 } from 'lucide-react'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

export default function DataChatWindow() {
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const { mappedRows, weights, dataSource, currency } = useAppStore()

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && !isMinimized) {
      inputRef.current?.focus()
    }
  }, [isOpen, isMinimized])

  // Calculate summary statistics
  const dataSummary = useMemo(() => {
    if (mappedRows.length === 0) return null

    // Filter out total rows
    const isTotalRow = (row: any) => {
      const creativeId = row.creative_id?.toLowerCase().trim() || ''
      const totalKeywords = ['total', 'all', 'summary', 'grand total', 'overall']
      return totalKeywords.some(keyword => creativeId.includes(keyword))
    }
    const dataRows = mappedRows.filter(row => !isTotalRow(row))
    
    // Calculate derived metrics
    const derived = dataRows.map(computeDerived)
    
    // Calculate statistics
    const calcStats = (values: number[]) => {
      const finiteValues = values.filter(v => Number.isFinite(v))
      if (finiteValues.length === 0) return { min: 0, max: 0, avg: 0 }
      return {
        min: Math.min(...finiteValues),
        max: Math.max(...finiteValues),
        avg: finiteValues.reduce((a, b) => a + b, 0) / finiteValues.length,
      }
    }

    const getValues = (key: keyof typeof derived[0]) => {
      return derived.map((d) => {
        const value = d[key] as unknown as number
        return Number.isFinite(value) ? value : 0
      })
    }

    // Get top performers (adaptive based on dataset size to reduce token usage)
    const { scored } = scoreRows(mappedRows, weights)
    const sorted = [...scored].sort((a, b) => b.score - a.score)
    // Use fewer rows for very large datasets
    const topN = dataRows.length > 1000 ? 5 : dataRows.length > 500 ? 8 : 10
    const topPerformersList = sorted.slice(0, topN)

    return {
      totalRows: dataRows.length,
      summary: {
        cvr: calcStats(getValues('cvr')),
        hookRate: calcStats(getValues('hookRate')),
        cpa: calcStats(getValues('cpa')),
        ctr: calcStats(getValues('ctr')),
        cpc: calcStats(getValues('cpc')),
        cpm: calcStats(getValues('cpm')),
        conversions: calcStats(getValues('conversions')),
        spend: calcStats(getValues('spend')),
        impressions: calcStats(dataRows.map(r => r.impressions)),
        clicks: calcStats(dataRows.map(r => r.clicks)),
      },
      topPerformers: topPerformersList.map(r => ({
        creative_id: r.creative_id,
        impressions: r.impressions,
        clicks: r.clicks,
        conversions: r.conversions,
        spend: r.spend,
        ctr: r.ctr,
        cvr: r.cvr,
        hook_rate: (r as any).hookRate || 0,
        cpa: r.cpa,
        cpc: r.cpc,
        cpm: r.cpm,
        score: r.score,
      })),
    }
  }, [mappedRows, weights])

  const getDataSummaryText = (): string | null => {
    if (!dataSummary) return null

    const { totalRows, summary, topPerformers } = dataSummary

    let summaryText = `Creative Performance Data Summary\n\n`
    summaryText += `Total Creatives: ${totalRows}\n\n`
    summaryText += `Summary Statistics (Min / Avg / Max):\n`
    summaryText += `- CVR: ${(summary.cvr.min * 100).toFixed(2)}% / ${(summary.cvr.avg * 100).toFixed(2)}% / ${(summary.cvr.max * 100).toFixed(2)}%\n`
    summaryText += `- Hook Rate: ${summary.hookRate.min.toFixed(2)}% / ${summary.hookRate.avg.toFixed(2)}% / ${summary.hookRate.max.toFixed(2)}%\n`
    summaryText += `- CPA: ${formatCurrency(summary.cpa.min, currency)} / ${formatCurrency(summary.cpa.avg, currency)} / ${formatCurrency(summary.cpa.max, currency)}\n`
    summaryText += `- CTR: ${(summary.ctr.min * 100).toFixed(2)}% / ${(summary.ctr.avg * 100).toFixed(2)}% / ${(summary.ctr.max * 100).toFixed(2)}%\n`
    summaryText += `- CPC: ${formatCurrency(summary.cpc.min, currency)} / ${formatCurrency(summary.cpc.avg, currency)} / ${formatCurrency(summary.cpc.max, currency)}\n`
    summaryText += `- CPM: ${formatCurrency(summary.cpm.min, currency)} / ${formatCurrency(summary.cpm.avg, currency)} / ${formatCurrency(summary.cpm.max, currency)}\n`
    summaryText += `- Conversions: ${summary.conversions.min.toFixed(0)} / ${summary.conversions.avg.toFixed(2)} / ${summary.conversions.max.toFixed(0)}\n`
    summaryText += `- Spend: ${formatCurrency(summary.spend.min, currency)} / ${formatCurrency(summary.spend.avg, currency)} / ${formatCurrency(summary.spend.max, currency)}\n`
    summaryText += `- Impressions: ${formatNumber(summary.impressions.min)} / ${formatNumber(summary.impressions.avg)} / ${formatNumber(summary.impressions.max)}\n`
    summaryText += `- Clicks: ${formatNumber(summary.clicks.min)} / ${formatNumber(summary.clicks.avg)} / ${formatNumber(summary.clicks.max)}\n\n`
    
    summaryText += `Top ${topPerformers.length} Performers (by score):\n`
    topPerformers.forEach((r, idx) => {
      // Very compact format to save tokens - only essential metrics
      summaryText += `${idx + 1}. ${r.creative_id}: Score=${r.score.toFixed(3)}, Conv=${r.conversions}, CPA=${r.cpa.toFixed(2)}, CVR=${(r.cvr * 100).toFixed(1)}%, CTR=${(r.ctr * 100).toFixed(2)}%, Impr=${formatNumber(r.impressions)}\n`
    })

    return summaryText
  }

  const sendMessage = async () => {
    if (!inputValue.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInputValue('')
    setIsLoading(true)

    try {
      const dataSummaryText = getDataSummaryText()
      if (!dataSummaryText) {
        const errorMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: 'No data available. Please upload and process your data first.',
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, errorMessage])
        setIsLoading(false)
        return
      }

      const apiKey = process.env.NEXT_PUBLIC_OPENAI_API_KEY || ''
      const url = 'https://api.openai.com/v1/chat/completions'

      // Build conversation history
      // Always include data summary in system message, but limit conversation history to reduce tokens
      const systemPrompt = `You are a helpful data analyst assistant. You have access to creative performance data with summary statistics and top performers. The data includes metrics like impressions, clicks, conversions, spend, CTR, CVR, CPA, hook rate, CPC, CPM, and performance scores.

${dataSummaryText}

Please analyze the data and answer the user's questions. Provide insights based on the actual data. Use plain text formatting - no markdown, no headings, no bold text. Keep responses clear and actionable. When referencing specific creatives, use their creative_id names from the data.`

      // Limit conversation history to last 8 messages to avoid token limits (system message is large)
      const recentMessages = messages.slice(-8)
      const conversationHistory = [
        { role: 'system', content: systemPrompt },
        ...recentMessages.map((msg) => ({ role: msg.role, content: msg.content })),
        { role: 'user', content: userMessage.content },
      ]

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o',
          messages: conversationHistory,
          temperature: 0.7,
          max_tokens: 1500,
        }),
      })

      if (!response.ok) {
        let errorText = ''
        let errorData: any = null
        try {
          errorData = await response.json()
          errorText = errorData.error?.message || JSON.stringify(errorData)
        } catch {
          errorText = await response.text().catch(() => `HTTP ${response.status}`)
        }
        
        // Handle token limit errors specifically
        if (response.status === 429 && errorText.includes('Request too large') || errorText.includes('tokens per min')) {
          throw new Error(`Request too large. Your dataset is very large (${mappedRows.length} rows). Please try asking a more specific question, or the system will use a smaller data subset on retry.`)
        }
        
        throw new Error(`HTTP error! status: ${response.status} - ${errorText}`)
      }

      const data = await response.json()
      const assistantContent = data.choices?.[0]?.message?.content || 'No response generated'

      const assistantMessage: Message = {
        id: (Date.now() + 2).toString(),
        role: 'assistant',
        content: assistantContent,
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, assistantMessage])
    } catch (error) {
      console.error('Chat error:', error)
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Error: ${error instanceof Error ? error.message : 'Failed to get response. Please try again.'}`,
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
      inputRef.current?.focus()
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const clearChat = () => {
    setMessages([])
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:opacity-90 transition-all flex items-center justify-center z-50"
        aria-label="Open chat"
      >
        <MessageCircle className="h-6 w-6" />
      </button>
    )
  }

  return (
    <div
      className={`fixed bottom-6 right-6 z-50 transition-all duration-300 ${
        isMinimized ? 'h-16' : 'h-[600px]'
      } w-[400px] flex flex-col`}
    >
      <Card className="flex flex-col h-full shadow-2xl border-2">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b bg-muted/50">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            <span className="font-semibold text-sm">Data Chat Assistant</span>
          </div>
          <div className="flex items-center gap-1">
            {mappedRows.length > 0 && (
              <span className="text-xs text-muted-foreground mr-2">
                {mappedRows.length} rows
              </span>
            )}
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearChat}
                className="h-7 px-2 text-xs"
              >
                Clear
              </Button>
            )}
            <button
              onClick={() => setIsMinimized(!isMinimized)}
              className="h-7 w-7 rounded-md hover:bg-accent flex items-center justify-center"
              aria-label={isMinimized ? 'Maximize' : 'Minimize'}
            >
              {isMinimized ? (
                <Maximize2 className="h-4 w-4" />
              ) : (
                <Minimize2 className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => {
                setIsOpen(false)
                setIsMinimized(false)
              }}
              className="h-7 w-7 rounded-md hover:bg-accent flex items-center justify-center"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            {/* Messages */}
            <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 ? (
                <div className="text-center text-sm text-muted-foreground py-8">
                  <MessageCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>Ask me anything about your data!</p>
                  <p className="text-xs mt-1">I have access to all your creative performance metrics.</p>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-lg px-4 py-2 ${
                        message.role === 'user'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted'
                      }`}
                    >
                      <div className="text-sm whitespace-pre-wrap">{message.content}</div>
                      <div
                        className={`text-xs mt-1 opacity-70 ${
                          message.role === 'user' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {message.timestamp.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>
                ))
              )}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-muted rounded-lg px-4 py-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </CardContent>

            {/* Input */}
            <div className="p-4 border-t">
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Ask a question about your data..."
                  disabled={isLoading || mappedRows.length === 0}
                  className="flex-1 h-10 rounded-xl border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                />
                <Button
                  onClick={sendMessage}
                  disabled={isLoading || !inputValue.trim() || mappedRows.length === 0}
                  size="sm"
                  className="h-10 px-4"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {mappedRows.length === 0 && (
                <p className="text-xs text-muted-foreground mt-2">
                  Upload and process your data first to use the chat.
                </p>
              )}
            </div>
          </>
        )}
      </Card>
    </div>
  )
}

