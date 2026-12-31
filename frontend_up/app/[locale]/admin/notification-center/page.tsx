'use client'

import { useState, useEffect } from 'react'
import { useRouter } from '@/navigation'
import { useAuth } from '@/hooks/use-auth'
import { apiClient } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
    Loader2,
    Send,
    Eye,
    Save,
    Trash2,
    Users,
    Check,
    ChevronsUpDown,
    X,
    Megaphone,
    Wrench,
    AlertTriangle,
    ShieldAlert,
    Sparkles,
    Power,
    Plus,
    Radio,
    Clock,
    Smartphone,
    Globe,
    Search,
    MapPin,
    Phone,
    IndianRupee,
    UserX,
    CheckSquare,
    Square,
    Pencil,
    Copy,
    BellRing
} from 'lucide-react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import moment from 'moment'
import { workerTypeSkills } from "@/lib/worker-data"
import { cn } from "@/lib/utils"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"

interface Template {
    _id: string
    name: string
    targetAudience: 'worker' | 'employer'
    title: string
    message: string
    variables: string[]
    actionUrl?: string
}

interface User {
    _id: string
    name: string
    email: string
    mobile?: string
    workerType?: string[]
    location?: { city?: string; formattedAddress?: string }
    locationName?: string
    city?: string
    state?: string
    companyName?: string
    expectedSalary?: {
        min?: number
        max?: number
        currency?: string
        period?: 'monthly' | 'daily' | 'hourly'
    }
}

export default function NotificationCenterPage() {
    const { user, isLoading: authLoading } = useAuth()
    const router = useRouter()

    // State
    const [activeTab, setActiveTab] = useState<'worker' | 'employer'>('worker')
    const [templates, setTemplates] = useState<Template[]>([])
    const [selectedTemplate, setSelectedTemplate] = useState<string>('')
    const [title, setTitle] = useState('')
    const [message, setMessage] = useState('')
    const [actionUrl, setActionUrl] = useState('')
    const [templateName, setTemplateName] = useState('')
    const [saveAsTemplate, setSaveAsTemplate] = useState(false)

    // Worker filters
    const [workerTypes, setWorkerTypes] = useState<string[]>([])
    const [location, setLocation] = useState('')

    // Employer filters
    const [hasActiveJobs, setHasActiveJobs] = useState(true)
    const [employerJobTypes, setEmployerJobTypes] = useState<string[]>([])
    const [employerLocation, setEmployerLocation] = useState('')
    const [openEmployerJobType, setOpenEmployerJobType] = useState(false)

    // Recipients
    const [filteredUsers, setFilteredUsers] = useState<User[]>([])
    const [selectedUsers, setSelectedUsers] = useState<string[]>([])
    const [recipientSearch, setRecipientSearch] = useState('')

    const handleRemoveUser = (userId: string) => {
        setFilteredUsers(prev => prev.filter(u => u._id !== userId))
        setSelectedUsers(prev => prev.filter(id => id !== userId))
        toast.info('User removed from recipient list')
    }

    const handleToggleSelectUser = (userId: string) => {
        setSelectedUsers(prev =>
            prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
        )
    }

    const handleToggleSelectAll = () => {
        if (selectedUsers.length === filteredUsers.length) {
            setSelectedUsers([])
        } else {
            setSelectedUsers(filteredUsers.map(u => u._id))
        }
    }

    const handleRemoveSelected = () => {
        if (selectedUsers.length === 0) return
        setFilteredUsers(prev => prev.filter(u => !selectedUsers.includes(u._id)))
        setSelectedUsers([])
        toast.info('Selected users removed from list')
    }

    const formatSalaryExpectation = (salary?: User['expectedSalary']) => {
        if (!salary || (!salary.min && !salary.max)) {
            return <span className="text-muted-foreground text-xs italic">Not specified</span>
        }
        const periodLabel = salary.period === 'daily' ? '/ day' : salary.period === 'hourly' ? '/ hr' : '/ mo'
        const minStr = salary.min ? `₹${salary.min.toLocaleString('en-IN')}` : '0'
        const maxStr = salary.max ? `₹${salary.max.toLocaleString('en-IN')}` : ''

        if (salary.min && salary.max) {
            return <span className="font-semibold text-emerald-600 dark:text-emerald-400">{`${minStr} – ${maxStr} ${periodLabel}`}</span>
        } else if (salary.min) {
            return <span className="font-semibold text-emerald-600 dark:text-emerald-400">{`From ${minStr} ${periodLabel}`}</span>
        } else {
            return <span className="font-semibold text-emerald-600 dark:text-emerald-400">{`Up to ${maxStr} ${periodLabel}`}</span>
        }
    }

    const displayedRecipients = filteredUsers.filter(u => {
        if (!recipientSearch.trim()) return true
        const q = recipientSearch.toLowerCase()
        const nameMatch = u.name?.toLowerCase().includes(q)
        const mobileMatch = u.mobile?.toLowerCase().includes(q)
        const cityMatch = (u.city || u.location?.city || u.locationName || '')?.toLowerCase().includes(q)
        const companyMatch = u.companyName?.toLowerCase().includes(q)
        return nameMatch || mobileMatch || cityMatch || companyMatch
    })

    // Channels & Type
    const [inApp, setInApp] = useState(true)
    const [pushNotification, setPushNotification] = useState(true)
    const [whatsApp, setWhatsApp] = useState(false)
    const [notificationType, setNotificationType] = useState('system')

    // Loading states
    const [loading, setLoading] = useState(false)
    const [filtering, setFiltering] = useState(false)
    const [sending, setSending] = useState(false)

    // Announcements & Maintenance Alerts State
    const [announcements, setAnnouncements] = useState<any[]>([])
    const [loadingAnnouncements, setLoadingAnnouncements] = useState(false)
    const [creatingAnnouncement, setCreatingAnnouncement] = useState(false)
    const [annTitle, setAnnTitle] = useState('')
    const [annMessage, setAnnMessage] = useState('')
    const [annType, setAnnType] = useState<'maintenance' | 'info' | 'warning' | 'critical' | 'success'>('maintenance')
    const [annTarget, setAnnTarget] = useState<'all' | 'worker' | 'employer'>('all')
    const [annPlatform, setAnnPlatform] = useState<'all' | 'web' | 'mobile'>('all')
    const [annDismissible, setAnnDismissible] = useState(true)
    const [annShowBanner, setAnnShowBanner] = useState(true)
    const [annSendInApp, setAnnSendInApp] = useState(false)
    const [annSendPush, setAnnSendPush] = useState(false)
    const [annActionUrl, setAnnActionUrl] = useState('')
    const [annActionLabel, setAnnActionLabel] = useState('Learn More')
    const [annStartDate, setAnnStartDate] = useState('')
    const [annEndDate, setAnnEndDate] = useState('')
    const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null)
    const [confirmDialog, setConfirmDialog] = useState<{
        action: 'broadcast' | 'bulk' | 'delete-ann'
        id?: string
        heading: string
        description: string
    } | null>(null)

    const ANNOUNCEMENT_PRESETS = [
        {
            label: 'Maintenance',
            type: 'maintenance' as const,
            title: 'Scheduled Maintenance',
            message: 'Platform services will be briefly unavailable on Sunday from 2:00 AM to 3:00 AM IST for server upgrades.',
        },
        {
            label: 'App Update',
            type: 'success' as const,
            title: 'New App Update Available',
            message: 'Update Shramik Seva on Google Play for faster job alerts, improved shift tracking, and bug fixes.',
        },
        {
            label: 'Festival Wishes',
            type: 'info' as const,
            title: 'Greetings from Shramik Seva',
            message: 'Wishing all our workers and employers health, safety, and success!',
        },
        {
            label: 'Important Alert',
            type: 'warning' as const,
            title: 'Important Notice',
            message: 'Never pay any brokerage or registration fee to anyone claiming to represent Shramik Seva.',
        },
    ]

    // Dropdown state
    const [openWorkerType, setOpenWorkerType] = useState(false)
    const workerRoles = Object.keys(workerTypeSkills)

    useEffect(() => {
        if (!authLoading && (!user || user.role !== 'admin')) {
            router.push('/auth/login')
            return
        }

        if (!authLoading) {
            fetchTemplates()
            fetchAnnouncements()
        }
    }, [user, authLoading, router])

    useEffect(() => {
        if (activeTab === 'worker' || activeTab === 'employer') {
            fetchTemplates()
        } else if (activeTab === ('announcements' as any)) {
            fetchAnnouncements()
        }
    }, [activeTab])

    const fetchAnnouncements = async () => {
        try {
            setLoadingAnnouncements(true)
            const res = await apiClient.getAllAnnouncements()
            if (res.success && Array.isArray(res.announcements)) {
                setAnnouncements(res.announcements)
            }
        } catch (err: any) {
            console.error('Failed to fetch announcements:', err)
        } finally {
            setLoadingAnnouncements(false)
        }
    }

    const fetchTemplates = async () => {
        try {
            const data = await apiClient.getNotificationTemplates(activeTab)
            setTemplates(data as Template[])
        } catch (error: any) {
            console.error('Error fetching templates:', error)
        }
    }

    const handleTemplateSelect = (templateId: string) => {
        const template = templates.find(t => t._id === templateId)
        if (template) {
            setSelectedTemplate(templateId)
            setTitle(template.title)
            setMessage(template.message)
            setActionUrl(template.actionUrl || '')
            setTemplateName(template.name)
        }
    }

    const handleFilterUsers = async () => {
        try {
            setFiltering(true)
            let data: any

            if (activeTab === 'worker') {
                data = await apiClient.getFilteredWorkers({
                    workerTypes: workerTypes.length > 0 ? workerTypes : undefined,
                    location: location || undefined
                })
            } else {
                data = await apiClient.getFilteredEmployers({
                    hasActiveJobs,
                    jobTypes: employerJobTypes.length > 0 ? employerJobTypes : undefined,
                    location: employerLocation || undefined
                })
            }

            setFilteredUsers(data.workers || data.employers || [])
            setSelectedUsers((data.workers || data.employers || []).map((u: User) => u._id))
            toast.success(`Found ${data.count} ${activeTab}s`)
        } catch (error: any) {
            toast.error(error.message || 'Failed to filter users')
        } finally {
            setFiltering(false)
        }
    }

    const handlePreview = async () => {
        try {
            const data = await apiClient.previewNotification({
                title,
                message,
                targetAudience: activeTab
            })

            const preview = data as any
            toast.info(
                <div>
                    <div className="font-bold">{preview.preview.title}</div>
                    <div className="text-sm mt-1">{preview.preview.message}</div>
                    <div className="text-xs mt-2 text-muted-foreground">
                        Sample: {preview.preview.sampleUser.name}
                    </div>
                </div>,
                { duration: 5000 }
            )
        } catch (error: any) {
            toast.error(error.message || 'Failed to preview')
        }
    }

    const handleSaveTemplate = async () => {
        try {
            if (!templateName) {
                toast.error('Please enter a template name')
                return
            }

            await apiClient.createNotificationTemplate({
                name: templateName,
                targetAudience: activeTab,
                title,
                message,
                variables: [],
                actionUrl
            })

            toast.success('Template saved successfully')
            fetchTemplates()
            setSaveAsTemplate(false)
            setTemplateName('')
            setActionUrl('')
        } catch (error: any) {
            toast.error(error.message || 'Failed to save template')
        }
    }

    const handleDeleteTemplate = async (id: string) => {
        try {
            await apiClient.deleteNotificationTemplate(id)
            toast.success('Template deleted')
            fetchTemplates()
            if (selectedTemplate === id) {
                setSelectedTemplate('')
                setTitle('')
                setMessage('')
                setActionUrl('')
            }
        } catch (error: any) {
            toast.error(error.message || 'Failed to delete template')
        }
    }

    const resetAnnouncementForm = () => {
        setEditingAnnouncementId(null)
        setAnnTitle('')
        setAnnMessage('')
        setAnnActionUrl('')
        setAnnActionLabel('Learn More')
        setAnnStartDate('')
        setAnnEndDate('')
        setAnnShowBanner(true)
        setAnnSendInApp(false)
        setAnnSendPush(false)
        setAnnDismissible(true)
        setAnnType('maintenance')
        setAnnTarget('all')
        setAnnPlatform('all')
    }

    const formatForDateTimeLocal = (iso?: string) => {
        if (!iso) return ''
        const d = new Date(iso)
        if (Number.isNaN(d.getTime())) return ''
        const pad = (n: number) => String(n).padStart(2, '0')
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    }

    const handleStartEditAnnouncement = (ann: any) => {
        setEditingAnnouncementId(ann._id)
        setAnnTitle(ann.title || '')
        setAnnMessage(ann.message || '')
        setAnnType(ann.type || 'info')
        setAnnTarget(ann.targetAudience || 'all')
        setAnnPlatform(ann.platform || 'all')
        setAnnDismissible(ann.isDismissible !== false)
        setAnnShowBanner(ann.isActive !== false)
        setAnnSendInApp(false)
        setAnnSendPush(false)
        setAnnActionUrl(ann.actionUrl || '')
        setAnnActionLabel(ann.actionLabel || 'Learn More')
        setAnnStartDate(formatForDateTimeLocal(ann.startDate))
        setAnnEndDate(formatForDateTimeLocal(ann.endDate))
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const handleDuplicateAnnouncement = (ann: any) => {
        setEditingAnnouncementId(null)
        setAnnTitle(ann.title || '')
        setAnnMessage(ann.message || '')
        setAnnType(ann.type || 'info')
        setAnnTarget(ann.targetAudience || 'all')
        setAnnPlatform(ann.platform || 'all')
        setAnnDismissible(ann.isDismissible !== false)
        setAnnShowBanner(true)
        setAnnSendInApp(false)
        setAnnSendPush(false)
        setAnnActionUrl(ann.actionUrl || '')
        setAnnActionLabel(ann.actionLabel || 'Learn More')
        setAnnStartDate('')
        setAnnEndDate('')
        window.scrollTo({ top: 0, behavior: 'smooth' })
        toast.info('Copied into composer as a new draft')
    }

    const executeAnnouncementSubmit = async () => {
        if (!annTitle.trim() || !annMessage.trim()) {
            toast.error('Title and announcement message are required')
            return
        }

        try {
            setCreatingAnnouncement(true)
            const payload = {
                title: annTitle.trim(),
                message: annMessage.trim(),
                type: annType,
                targetAudience: annTarget,
                platform: annPlatform,
                isDismissible: annDismissible,
                actionUrl: annActionUrl.trim() || undefined,
                actionLabel: annActionLabel.trim() || undefined,
                startDate: annStartDate || undefined,
                endDate: annEndDate || undefined,
            }

            if (editingAnnouncementId) {
                const res = await apiClient.updateAnnouncement(editingAnnouncementId, {
                    ...payload,
                    isActive: annShowBanner,
                })
                if (res.success) {
                    toast.success('Announcement updated successfully!')
                    resetAnnouncementForm()
                    fetchAnnouncements()
                    window.dispatchEvent(new Event('shramik:announcements-updated'))
                }
            } else {
                const res = await apiClient.createAnnouncement({
                    ...payload,
                    showBanner: annShowBanner,
                    sendInApp: annSendInApp,
                    sendPush: annSendPush,
                })
                if (res.success) {
                    toast.success('Service announcement broadcasted successfully!')
                    resetAnnouncementForm()
                    fetchAnnouncements()
                    window.dispatchEvent(new Event('shramik:announcements-updated'))
                }
            }
        } catch (err: any) {
            toast.error(err.message || 'Failed to save announcement')
        } finally {
            setCreatingAnnouncement(false)
        }
    }

    const handleCreateAnnouncement = () => {
        if (!annTitle.trim() || !annMessage.trim()) {
            toast.error('Title and announcement message are required')
            return
        }
        if (!editingAnnouncementId && !annShowBanner && !annSendInApp && !annSendPush) {
            toast.error('Select at least one delivery option (Top Banner, In-App, or Mobile Push)')
            return
        }
        if (!editingAnnouncementId && (annSendInApp || annSendPush)) {
            const channels = [
                annShowBanner && 'Top Banner',
                annSendInApp && 'In-App Notification',
                annSendPush && 'Mobile Push',
            ].filter(Boolean).join(' + ')
            setConfirmDialog({
                action: 'broadcast',
                heading: 'Confirm Broadcast Delivery',
                description: `Deliver via ${channels} to ${annTarget === 'all' ? 'all users' : `${annTarget}s`} (${annPlatform})?`,
            })
            return
        }
        executeAnnouncementSubmit()
    }

    const handleToggleAnnouncement = async (id: string) => {
        try {
            const res = await apiClient.toggleAnnouncementStatus(id)
            if (res.success) {
                toast.success(res.message || 'Status updated')
                fetchAnnouncements()
                window.dispatchEvent(new Event('shramik:announcements-updated'))
            }
        } catch (err: any) {
            toast.error(err.message || 'Failed to update status')
        }
    }

    const executeDeleteAnnouncement = async (id: string) => {
        try {
            const res = await apiClient.deleteAnnouncement(id)
            if (res.success) {
                toast.success('Announcement deleted')
                if (editingAnnouncementId === id) {
                    resetAnnouncementForm()
                }
                fetchAnnouncements()
                window.dispatchEvent(new Event('shramik:announcements-updated'))
            }
        } catch (err: any) {
            toast.error(err.message || 'Failed to delete announcement')
        }
    }

    const handleDeleteAnnouncement = (id: string) => {
        setConfirmDialog({
            action: 'delete-ann',
            id,
            heading: 'Delete Announcement?',
            description: 'This permanently removes the announcement from the website banner and history.',
        })
    }

    const executeBulkSend = async () => {
        try {
            if (!title || !message) {
                toast.error('Title and message are required')
                return
            }

            if (selectedUsers.length === 0) {
                toast.error('No recipients selected')
                return
            }

            if (!inApp && !pushNotification && !whatsApp) {
                toast.error('Select at least one delivery channel')
                return
            }

            setSending(true)

            const result = await apiClient.sendBulkNotification({
                userIds: selectedUsers,
                title,
                message,
                type: notificationType,
                actionUrl: actionUrl || undefined,
                channels: { inApp, push: pushNotification, whatsApp }
            })

            const res = result as any
            toast.success(
                <div>
                    <div className="font-bold">Notifications sent!</div>
                    {inApp && <div className="text-sm">In-App: {res.results?.inApp?.success ?? 0} sent, {res.results?.inApp?.failed ?? 0} failed</div>}
                    {pushNotification && <div className="text-sm">Mobile Push: {res.results?.push?.success ?? 0} sent, {res.results?.push?.failed ?? 0} failed</div>}
                    {whatsApp && <div className="text-sm">WhatsApp: {res.results?.whatsApp?.success ?? 0} sent, {res.results?.whatsApp?.failed ?? 0} failed</div>}
                </div>,
                { duration: 5000 }
            )

            // Reset form
            setTitle('')
            setMessage('')
            setActionUrl('')
            setSelectedUsers([])
            setFilteredUsers([])
        } catch (error: any) {
            toast.error(error.message || 'Failed to send notifications')
        } finally {
            setSending(false)
        }
    }

    const handleSend = () => {
        if (!title || !message) {
            toast.error('Title and message are required')
            return
        }
        if (selectedUsers.length === 0) {
            toast.error('No recipients selected')
            return
        }
        if (!inApp && !pushNotification && !whatsApp) {
            toast.error('Select at least one delivery channel')
            return
        }
        const activeChannels = [
            inApp && 'In-App',
            pushNotification && 'Mobile Push',
            whatsApp && 'WhatsApp'
        ].filter(Boolean).join(', ')

        setConfirmDialog({
            action: 'bulk',
            heading: `Send to ${selectedUsers.length} ${activeTab}(s)?`,
            description: `Channels: ${activeChannels}. Title: "${title}"`,
        })
    }

    if (authLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-4xl font-bold">Notification Center</h1>
                <p className="text-muted-foreground mt-2">Send targeted notifications to workers and employers</p>
            </div>

            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
                <TabsList className="grid w-full max-w-2xl grid-cols-3">
                    <TabsTrigger value="worker" className="gap-2">
                        <Users className="w-4 h-4" />
                        Targeted Workers
                    </TabsTrigger>
                    <TabsTrigger value="employer" className="gap-2">
                        <Users className="w-4 h-4" />
                        Targeted Employers
                    </TabsTrigger>
                    <TabsTrigger value="announcements" className="gap-2">
                        <Radio className="w-4 h-4 text-amber-500" />
                        Service & Maintenance Alerts
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="worker" className="space-y-6">
                    {/* Worker Filters */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Filter Workers</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Job Roles</label>
                                <Popover open={openWorkerType} onOpenChange={setOpenWorkerType}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={openWorkerType}
                                            className="w-full justify-between"
                                        >
                                            {workerTypes.length > 0
                                                ? `${workerTypes.length} selected`
                                                : "Select job roles..."}
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[400px] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search job role..." />
                                            <CommandList>
                                                <CommandEmpty>No job role found.</CommandEmpty>
                                                <CommandGroup>
                                                    {workerRoles.map((role) => (
                                                        <CommandItem
                                                            key={role}
                                                            value={role}
                                                            onSelect={(currentValue) => {
                                                                setWorkerTypes(prev =>
                                                                    prev.includes(currentValue)
                                                                        ? prev.filter(item => item !== currentValue)
                                                                        : [...prev, currentValue]
                                                                )
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    workerTypes.includes(role) ? "opacity-100" : "opacity-0"
                                                                )}
                                                            />
                                                            {role}
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                                {workerTypes.length > 0 && (
                                    <div className="flex flex-wrap gap-2 mt-2">
                                        {workerTypes.map(type => (
                                            <div key={type} className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs flex items-center gap-1">
                                                {type}
                                                <X
                                                    className="w-3 h-3 cursor-pointer"
                                                    onClick={() => setWorkerTypes(prev => prev.filter(t => t !== type))}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium">Location (City)</label>
                                <Input
                                    placeholder="Enter city name (e.g., Mumbai, Pune)..."
                                    value={location}
                                    onChange={(e) => setLocation(e.target.value)}
                                />
                                <p className="text-xs text-muted-foreground">
                                    Leave empty to search in all locations
                                </p>
                            </div>

                            <Button onClick={handleFilterUsers} disabled={filtering} className="w-full">
                                {filtering ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Users className="w-4 h-4 mr-2" />}
                                Filter Workers
                            </Button>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="employer" className="space-y-6">
                    {/* Employer Filters */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Filter Employers</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center space-x-2">
                                <input
                                    type="checkbox"
                                    checked={hasActiveJobs}
                                    onChange={(e) => setHasActiveJobs(e.target.checked)}
                                    className="w-4 h-4"
                                />
                                <label className="text-sm font-medium">Only employers with active jobs</label>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium">Job Types Posted</label>
                                <Popover open={openEmployerJobType} onOpenChange={setOpenEmployerJobType}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={openEmployerJobType}
                                            className="w-full justify-between"
                                        >
                                            {employerJobTypes.length > 0
                                                ? `${employerJobTypes.length} selected`
                                                : "Select job types..."}
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[400px] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search job type..." />
                                            <CommandList>
                                                <CommandEmpty>No job type found.</CommandEmpty>
                                                <CommandGroup>
                                                    {workerRoles.map((role) => (
                                                        <CommandItem
                                                            key={role}
                                                            value={role}
                                                            onSelect={(currentValue) => {
                                                                setEmployerJobTypes(prev =>
                                                                    prev.includes(currentValue)
                                                                        ? prev.filter(item => item !== currentValue)
                                                                        : [...prev, currentValue]
                                                                )
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    employerJobTypes.includes(role) ? "opacity-100" : "opacity-0"
                                                                )}
                                                            />
                                                            {role}
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                                {employerJobTypes.length > 0 && (
                                    <div className="flex flex-wrap gap-2 mt-2">
                                        {employerJobTypes.map(type => (
                                            <div key={type} className="bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs flex items-center gap-1">
                                                {type}
                                                <X
                                                    className="w-3 h-3 cursor-pointer"
                                                    onClick={() => setEmployerJobTypes(prev => prev.filter(t => t !== type))}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium">Location (City)</label>
                                <Input
                                    placeholder="Enter city name..."
                                    value={employerLocation}
                                    onChange={(e) => setEmployerLocation(e.target.value)}
                                />
                            </div>

                            <Button onClick={handleFilterUsers} disabled={filtering} className="w-full">
                                {filtering ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Users className="w-4 h-4 mr-2" />}
                                Filter Employers
                            </Button>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Tab 3: Announcements & Maintenance Alerts Content */}
                <TabsContent value="announcements" className="space-y-6 mt-6">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Create Announcement Form (2 cols) */}
                        <div className="lg:col-span-2 space-y-6">
                            <Card className="border-border">
                                <CardHeader className="space-y-3">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <CardTitle className="text-lg flex items-center gap-2">
                                            <Megaphone className="w-5 h-5 text-amber-500" />
                                            {editingAnnouncementId ? 'Edit Service Announcement' : 'Broadcast New Service Announcement / Maintenance'}
                                        </CardTitle>
                                        {editingAnnouncementId && (
                                            <Button variant="ghost" size="sm" onClick={resetAnnouncementForm} className="h-8 text-xs">
                                                Cancel Edit
                                            </Button>
                                        )}
                                    </div>
                                    {!editingAnnouncementId && (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-[11px] font-medium text-muted-foreground mr-1">Quick presets:</span>
                                            {ANNOUNCEMENT_PRESETS.map((preset) => (
                                                <Button
                                                    key={preset.label}
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 px-2.5 text-[11px]"
                                                    onClick={() => {
                                                        setAnnType(preset.type)
                                                        setAnnTitle(preset.title)
                                                        setAnnMessage(preset.message)
                                                    }}
                                                >
                                                    {preset.label}
                                                </Button>
                                            ))}
                                        </div>
                                    )}
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold">Alert Type</label>
                                            <select
                                                value={annType}
                                                onChange={(e) => setAnnType(e.target.value as any)}
                                                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                            >
                                                <option value="maintenance">🛠️ Maintenance Notice</option>
                                                <option value="critical">🚨 Critical Alert</option>
                                                <option value="warning">⚠️ Important Warning</option>
                                                <option value="info">📢 General Info</option>
                                                <option value="success">✨ Feature / Success</option>
                                            </select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold">Target Audience</label>
                                            <select
                                                value={annTarget}
                                                onChange={(e) => setAnnTarget(e.target.value as any)}
                                                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                            >
                                                <option value="all">Everyone (All Users)</option>
                                                <option value="worker">Workers Only</option>
                                                <option value="employer">Employers Only</option>
                                            </select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold">Platform</label>
                                            <select
                                                value={annPlatform}
                                                onChange={(e) => setAnnPlatform(e.target.value as any)}
                                                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                            >
                                                <option value="all">All (Web & Mobile)</option>
                                                <option value="web">Web App Only</option>
                                                <option value="mobile">Mobile App Only</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs font-semibold">Title / Headline</label>
                                        <Input
                                            placeholder="e.g., Scheduled Platform Maintenance on Sunday 2 AM - 4 AM IST"
                                            value={annTitle}
                                            onChange={(e) => setAnnTitle(e.target.value)}
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs font-semibold">Detailed Message</label>
                                        <Textarea
                                            placeholder="Explain the alert clearly to users (e.g. Services will be momentarily paused for database optimization)..."
                                            value={annMessage}
                                            onChange={(e) => setAnnMessage(e.target.value)}
                                            rows={3}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold">Action Link (Optional URL)</label>
                                            <Input
                                                placeholder="https://..."
                                                value={annActionUrl}
                                                onChange={(e) => setAnnActionUrl(e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold">Button Label</label>
                                            <Input
                                                placeholder="Learn More"
                                                value={annActionLabel}
                                                onChange={(e) => setAnnActionLabel(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold">Start Schedule (Optional)</label>
                                            <Input
                                                type="datetime-local"
                                                value={annStartDate}
                                                onChange={(e) => setAnnStartDate(e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold">End / Expiry Schedule (Optional)</label>
                                            <Input
                                                type="datetime-local"
                                                value={annEndDate}
                                                onChange={(e) => setAnnEndDate(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    <div className="p-3.5 bg-muted/40 rounded-lg space-y-3 border border-border/50">
                                        <div className="text-xs font-semibold text-foreground">
                                            Delivery Actions
                                        </div>

                                        <div className="space-y-2">
                                            <div className="flex items-start space-x-2">
                                                <input
                                                    type="checkbox"
                                                    id="showBannerCheck"
                                                    checked={annShowBanner}
                                                    onChange={(e) => setAnnShowBanner(e.target.checked)}
                                                    className="w-4 h-4 mt-0.5 text-primary rounded"
                                                />
                                                <label htmlFor="showBannerCheck" className="text-xs font-medium cursor-pointer">
                                                    Show as Top Sliding Banner on Website / App
                                                </label>
                                            </div>

                                            {annShowBanner && (
                                                <div className="flex items-center space-x-2 pl-6">
                                                    <input
                                                        type="checkbox"
                                                        id="dismissibleCheck"
                                                        checked={annDismissible}
                                                        onChange={(e) => setAnnDismissible(e.target.checked)}
                                                        className="w-3.5 h-3.5 text-primary rounded"
                                                    />
                                                    <label htmlFor="dismissibleCheck" className="text-[11px] text-muted-foreground cursor-pointer">
                                                        Allow users to dismiss the banner (uncheck for critical lockouts)
                                                    </label>
                                                </div>
                                            )}

                                            {!editingAnnouncementId && (
                                                <>
                                                    <div className="flex items-start space-x-2">
                                                        <input
                                                            type="checkbox"
                                                            id="inAppBlastCheck"
                                                            checked={annSendInApp}
                                                            onChange={(e) => setAnnSendInApp(e.target.checked)}
                                                            className="w-4 h-4 mt-0.5 text-primary rounded"
                                                        />
                                                        <label htmlFor="inAppBlastCheck" className="text-xs font-medium cursor-pointer">
                                                            Send as In-App Notification (Bell & Notifications List)
                                                        </label>
                                                    </div>

                                                    <div className="flex items-start space-x-2">
                                                        <input
                                                            type="checkbox"
                                                            id="pushBlastCheck"
                                                            checked={annSendPush}
                                                            onChange={(e) => setAnnSendPush(e.target.checked)}
                                                            className="w-4 h-4 mt-0.5 text-primary rounded"
                                                        />
                                                        <label htmlFor="pushBlastCheck" className="text-xs font-medium cursor-pointer text-amber-700 dark:text-amber-400">
                                                            Send as Mobile Push Notification (Device Status Bar Alert)
                                                        </label>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <Button
                                        onClick={handleCreateAnnouncement}
                                        disabled={creatingAnnouncement}
                                        className="w-full bg-amber-600 hover:bg-amber-700 text-white gap-2 font-semibold"
                                    >
                                        {creatingAnnouncement ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
                                        {editingAnnouncementId
                                            ? 'Save Announcement Changes'
                                            : annShowBanner && (annSendInApp || annSendPush)
                                                ? 'Publish Banner & Send Notification'
                                                : annShowBanner
                                                    ? 'Publish Top Banner'
                                                    : 'Send Broadcast Notification'}
                                    </Button>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Live Banner & Mobile Push Preview (1 col) */}
                        <div className="space-y-4">
                            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                                Live Top Banner Preview
                            </div>

                            <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-md">
                                <div className={`p-3 rounded-lg text-xs space-y-2 shadow-sm ${
                                    annType === 'maintenance' ? 'bg-amber-600 text-white' :
                                    annType === 'critical' ? 'bg-rose-600 text-white' :
                                    annType === 'warning' ? 'bg-amber-400 text-slate-950' :
                                    annType === 'success' ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white'
                                }`}>
                                    <div className="flex items-center justify-between font-bold">
                                        <div className="flex items-center gap-1.5">
                                            {annType === 'maintenance' ? <Wrench className="w-3.5 h-3.5" /> :
                                             annType === 'critical' ? <ShieldAlert className="w-3.5 h-3.5" /> :
                                             annType === 'warning' ? <AlertTriangle className="w-3.5 h-3.5" /> :
                                             annType === 'success' ? <Sparkles className="w-3.5 h-3.5" /> : <Megaphone className="w-3.5 h-3.5" />}
                                            <span className={`uppercase text-[10px] tracking-wider px-1.5 py-0.5 rounded ${annType === 'warning' ? 'bg-slate-950/15' : 'bg-black/20'}`}>
                                                {annType}
                                            </span>
                                        </div>
                                        {annDismissible && <X className="w-3.5 h-3.5 opacity-80" />}
                                    </div>
                                    <div className="font-semibold">
                                        {annTitle || 'Scheduled Maintenance Notice'}
                                    </div>
                                    <p className="opacity-90 leading-relaxed text-[11px]">
                                        {annMessage || 'Services will be temporarily paused for routine server upgrades.'}
                                    </p>
                                    {annActionUrl && (
                                        <div className="pt-1">
                                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium ${annType === 'warning' ? 'bg-slate-950/15' : 'bg-white/20'}`}>
                                                {annActionLabel || 'Learn More'} →
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {annSendPush && !editingAnnouncementId && (
                                    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5">
                                        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                            <BellRing className="w-3 h-3 text-amber-500" />
                                            Mobile Push Preview
                                        </div>
                                        <div className="text-xs font-semibold text-foreground">
                                            {annTitle || 'Scheduled Maintenance Notice'}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground line-clamp-3">
                                            {annMessage || 'Services will be temporarily paused for routine server upgrades.'}
                                        </p>
                                    </div>
                                )}

                                <div className="text-[11px] text-muted-foreground bg-muted/30 p-2.5 rounded-lg space-y-1">
                                    <div>• Target: <span className="font-semibold capitalize text-foreground">{annTarget}</span> ({annPlatform})</div>
                                    <div>• Top Banner: <span className="font-semibold text-foreground">{annShowBanner ? 'Enabled' : 'Off'}</span></div>
                                    <div>• In-App Bell: <span className="font-semibold text-foreground">{annSendInApp && !editingAnnouncementId ? 'Enabled' : 'Off'}</span></div>
                                    <div>• Mobile Push: <span className="font-semibold text-foreground">{annSendPush && !editingAnnouncementId ? 'Enabled' : 'Off'}</span></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Active & Past Announcements Table */}
                    <Card className="border-border">
                        <CardHeader>
                            <CardTitle className="text-base font-semibold">Active & Historical Broadcasts</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {loadingAnnouncements ? (
                                <div className="flex items-center justify-center py-8">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                </div>
                            ) : announcements.length === 0 ? (
                                <div className="text-center py-8 text-sm text-muted-foreground">
                                    No broadcast announcements found. Create one above to notify all users.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs text-left">
                                        <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px]">
                                            <tr>
                                                <th className="p-3">Status</th>
                                                <th className="p-3">Type</th>
                                                <th className="p-3">Title & Message</th>
                                                <th className="p-3">Audience</th>
                                                <th className="p-3">Schedule</th>
                                                <th className="p-3 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {announcements.map((ann) => (
                                                <tr key={ann._id} className="hover:bg-muted/20">
                                                    <td className="p-3">
                                                        <Badge variant={ann.isActive ? "default" : "outline"} className={ann.isActive ? "bg-emerald-600 text-white" : ""}>
                                                            {ann.isActive ? "Active" : "Disabled"}
                                                        </Badge>
                                                    </td>
                                                    <td className="p-3">
                                                        <span className="font-medium capitalize">{ann.type}</span>
                                                    </td>
                                                    <td className="p-3 max-w-xs">
                                                        <div className="font-semibold text-foreground">{ann.title}</div>
                                                        <div className="text-muted-foreground truncate">{ann.message}</div>
                                                    </td>
                                                    <td className="p-3">
                                                        <div className="capitalize">{ann.targetAudience} ({ann.platform})</div>
                                                    </td>
                                                    <td className="p-3 text-muted-foreground text-[11px]">
                                                        {ann.startDate ? moment(ann.startDate).format("MMM DD, HH:mm") : "Immediate"}
                                                        {ann.endDate ? ` → ${moment(ann.endDate).format("MMM DD, HH:mm")}` : " (No Expiry)"}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => handleStartEditAnnouncement(ann)}
                                                                className="h-7 w-7 p-0"
                                                                title="Edit announcement"
                                                            >
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => handleDuplicateAnnouncement(ann)}
                                                                className="h-7 w-7 p-0"
                                                                title="Duplicate as new draft"
                                                            >
                                                                <Copy className="w-3.5 h-3.5" />
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() => handleToggleAnnouncement(ann._id)}
                                                                className="h-7 px-2 text-[11px] gap-1"
                                                            >
                                                                <Power className="w-3 h-3" />
                                                                {ann.isActive ? "Disable" : "Enable"}
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => handleDeleteAnnouncement(ann._id)}
                                                                className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10"
                                                                title="Delete announcement"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </Button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Targeted Notification Composer (Only for worker / employer tabs) */}
            {activeTab !== ('announcements' as any) && (
              <>
                {/* Recipients Preview & Management Section */}
                {filteredUsers.length > 0 && (
                    <Card className="border-border shadow-sm">
                        <CardHeader className="pb-3 border-b border-border/60">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                                        <Users className="w-5 h-5 text-primary" />
                                        Filtered Recipients ({selectedUsers.length} of {filteredUsers.length} selected)
                                    </CardTitle>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Review the matched {activeTab} list below. You can remove individual users or toggle selection before dispatching.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={handleToggleSelectAll}
                                        className="h-8 text-xs gap-1.5"
                                    >
                                        {selectedUsers.length === filteredUsers.length ? (
                                            <>
                                                <Square className="w-3.5 h-3.5" />
                                                Deselect All
                                            </>
                                        ) : (
                                            <>
                                                <CheckSquare className="w-3.5 h-3.5" />
                                                Select All ({filteredUsers.length})
                                            </>
                                        )}
                                    </Button>
                                    {selectedUsers.length > 0 && selectedUsers.length < filteredUsers.length && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={handleRemoveSelected}
                                            className="h-8 text-xs text-destructive hover:bg-destructive/10 gap-1"
                                        >
                                            <UserX className="w-3.5 h-3.5" />
                                            Remove Unselected
                                        </Button>
                                    )}
                                </div>
                            </div>

                            {/* Search Filter Bar */}
                            <div className="pt-2">
                                <div className="relative">
                                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
                                    <Input
                                        placeholder={`Search among ${filteredUsers.length} ${activeTab}s by name, contact no, city...`}
                                        value={recipientSearch}
                                        onChange={(e) => setRecipientSearch(e.target.value)}
                                        className="pl-9 h-9 text-xs"
                                    />
                                    {recipientSearch && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setRecipientSearch('')}
                                            className="absolute right-1 top-1 h-7 w-7 p-0 text-muted-foreground"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="max-h-[380px] overflow-y-auto overflow-x-auto">
                                <table className="w-full text-xs text-left">
                                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] sticky top-0 z-10 backdrop-blur-sm">
                                        <tr>
                                            <th className="p-3 w-10 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedUsers.length > 0 && selectedUsers.length === filteredUsers.length}
                                                    onChange={handleToggleSelectAll}
                                                    className="w-3.5 h-3.5 rounded text-primary border-border cursor-pointer"
                                                />
                                            </th>
                                            <th className="p-3 font-semibold">User Name</th>
                                            <th className="p-3 font-semibold">Contact No</th>
                                            <th className="p-3 font-semibold">City</th>
                                            <th className="p-3 font-semibold">
                                                {activeTab === 'worker' ? 'Salary Expectation' : 'Company / Category'}
                                            </th>
                                            <th className="p-3 font-semibold text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/60">
                                        {displayedRecipients.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                                                    No recipients match &quot;{recipientSearch}&quot;
                                                </td>
                                            </tr>
                                        ) : (
                                            displayedRecipients.map((u) => {
                                                const isSelected = selectedUsers.includes(u._id)
                                                const userCity = u.city || u.location?.city || u.locationName?.split(',')[0]?.trim() || 'N/A'
                                                const contactNo = u.mobile || u.email || 'N/A'

                                                return (
                                                    <tr
                                                        key={u._id}
                                                        className={cn(
                                                            "hover:bg-muted/30 transition-colors",
                                                            !isSelected && "opacity-60 bg-muted/10"
                                                        )}
                                                    >
                                                        <td className="p-3 text-center">
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => handleToggleSelectUser(u._id)}
                                                                className="w-3.5 h-3.5 rounded text-primary border-border cursor-pointer"
                                                            />
                                                        </td>
                                                        <td className="p-3">
                                                            <div className="font-semibold text-foreground flex items-center gap-1.5">
                                                                {u.name}
                                                                {activeTab === 'worker' && u.workerType && u.workerType.length > 0 && (
                                                                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                                                                        {u.workerType[0]}
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                            {u.email && u.email !== u.name && (
                                                                <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                                                                    {u.email}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="p-3">
                                                            <div className="flex items-center gap-1.5 font-mono text-[11px] text-foreground">
                                                                <Phone className="w-3 h-3 text-muted-foreground" />
                                                                {contactNo}
                                                            </div>
                                                        </td>
                                                        <td className="p-3">
                                                            <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
                                                                <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                                                                <span className="font-medium text-foreground">{userCity}</span>
                                                            </div>
                                                        </td>
                                                        <td className="p-3">
                                                            {activeTab === 'worker' ? (
                                                                <div className="flex items-center gap-1 text-xs">
                                                                    {formatSalaryExpectation(u.expectedSalary)}
                                                                </div>
                                                            ) : (
                                                                <div className="text-xs text-foreground font-medium">
                                                                    {u.companyName || 'Employer Account'}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="p-3 text-right">
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => handleRemoveUser(u._id)}
                                                                className="h-7 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive text-xs gap-1"
                                                                title="Remove user from recipient list"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                                <span className="hidden sm:inline">Remove</span>
                                                            </Button>
                                                        </td>
                                                    </tr>
                                                )
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <div className="p-3 bg-muted/20 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                                <div>
                                    Showing <span className="font-semibold text-foreground">{displayedRecipients.length}</span> of <span className="font-semibold text-foreground">{filteredUsers.length}</span> matched recipients
                                </div>
                                <div className="font-medium text-foreground flex items-center gap-2">
                                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
                                    <span>{selectedUsers.length} selected for notification delivery</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Template Selection */}
                <Card>
                    <CardHeader>
                        <CardTitle>Templates</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                            {templates.map((template) => (
                                <div key={template._id} className="flex items-center gap-2">
                                    <Button
                                        variant={selectedTemplate === template._id ? 'default' : 'outline'}
                                        size="sm"
                                        onClick={() => handleTemplateSelect(template._id)}
                                        className="flex-1"
                                    >
                                        {template.name}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => handleDeleteTemplate(template._id)}
                                    >
                                        <Trash2 className="w-4 h-4 text-destructive" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {/* Message Composer */}
                <Card>
                    <CardHeader>
                        <CardTitle>Compose Notification</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <label className="text-sm font-medium">Notification Type</label>
                            <select
                                value={notificationType}
                                onChange={(e) => setNotificationType(e.target.value)}
                                className="w-full h-10 px-3 py-2 text-sm rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                            >
                                <option value="system">📢 System Alert / Notice</option>
                                <option value="job_approved">💼 Job Announcement</option>
                                <option value="worker_hired">🤝 Hiring Alert</option>
                                <option value="work_log_updated">⏱️ Work & Attendance Update</option>
                                <option value="payment_received">💳 Payment & Subscription Alert</option>
                                <option value="new_application">📄 Job Application Notice</option>
                                <option value="new_message">💬 Direct Platform Message</option>
                            </select>
                            <p className="text-xs text-muted-foreground mt-1">
                                Sets the notification classification, priority, and Android notification channel
                            </p>
                        </div>

                        <div>
                            <label className="text-sm font-medium">Title</label>
                            <Input
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Notification title"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium">Message</label>
                            <Textarea
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                placeholder="Use variables: {name}, {jobRole}, {location}, {companyName}"
                                rows={5}
                            />
                            <p className="text-xs text-muted-foreground mt-1">
                                Available variables: {'{name}'}, {'{jobRole}'}, {'{location}'}, {'{companyName}'}
                            </p>
                        </div>

                        <div>
                            <label className="text-sm font-medium">Action URL (Optional)</label>
                            <Input
                                value={actionUrl}
                                onChange={(e) => setActionUrl(e.target.value)}
                                placeholder="e.g., /dashboard/worker/jobs or https://shramikseva.com/offers"
                            />
                            <p className="text-xs text-muted-foreground mt-1">
                                Where should the user go when they click the notification?
                            </p>
                        </div>

                        {/* Save as Template */}
                        <div className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                checked={saveAsTemplate}
                                onChange={(e) => setSaveAsTemplate(e.target.checked)}
                                className="w-4 h-4"
                            />
                            <label className="text-sm font-medium">Save as template</label>
                        </div>

                        {saveAsTemplate && (
                            <div className="flex gap-2">
                                <Input
                                    value={templateName}
                                    onChange={(e) => setTemplateName(e.target.value)}
                                    placeholder="Template name"
                                />
                                <Button onClick={handleSaveTemplate}>
                                    <Save className="w-4 h-4 mr-2" />
                                    Save
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Delivery Channels */}
                <Card>
                    <CardHeader>
                        <CardTitle>Delivery Channels</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                id="channelInApp"
                                checked={inApp}
                                onChange={(e) => setInApp(e.target.checked)}
                                className="w-4 h-4 text-primary rounded"
                            />
                            <label htmlFor="channelInApp" className="text-sm font-medium cursor-pointer">
                                In-App Notification (Database & Notification Bell)
                            </label>
                        </div>
                        <div className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                id="channelPush"
                                checked={pushNotification}
                                onChange={(e) => setPushNotification(e.target.checked)}
                                className="w-4 h-4 text-primary rounded"
                            />
                            <label htmlFor="channelPush" className="text-sm font-medium cursor-pointer text-amber-600 dark:text-amber-400 font-semibold">
                                Mobile Push Notification (Instant Status Bar, Sound & Heads-up Alert)
                            </label>
                        </div>
                        <div className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                id="channelWhatsApp"
                                checked={whatsApp}
                                onChange={(e) => setWhatsApp(e.target.checked)}
                                className="w-4 h-4 text-primary rounded"
                            />
                            <label htmlFor="channelWhatsApp" className="text-sm font-medium cursor-pointer">
                                WhatsApp Message
                            </label>
                        </div>
                    </CardContent>
                </Card>

                {/* Actions */}
                <div className="flex gap-4">
                    <Button onClick={handlePreview} variant="outline">
                        <Eye className="w-4 h-4 mr-2" />
                        Preview
                    </Button>
                    <Button onClick={handleSend} disabled={sending || selectedUsers.length === 0}>
                        {sending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Send className="w-4 h-4 mr-2" />}
                        Send to {selectedUsers.length} Recipients
                    </Button>
                </div>
              </>
            )}

            {/* Confirmation Dialog */}
            <Dialog open={!!confirmDialog} onOpenChange={(open) => !open && setConfirmDialog(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{confirmDialog?.heading}</DialogTitle>
                        <DialogDescription>{confirmDialog?.description}</DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setConfirmDialog(null)}>
                            Cancel
                        </Button>
                        <Button
                            variant={confirmDialog?.action === 'delete-ann' ? 'destructive' : 'default'}
                            onClick={() => {
                                const current = confirmDialog
                                setConfirmDialog(null)
                                if (!current) return
                                if (current.action === 'broadcast') executeAnnouncementSubmit()
                                else if (current.action === 'bulk') executeBulkSend()
                                else if (current.action === 'delete-ann' && current.id) executeDeleteAnnouncement(current.id)
                            }}
                        >
                            Confirm
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
