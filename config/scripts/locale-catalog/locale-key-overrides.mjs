import { mergeLocaleKeyOverrides } from './locale-key-override-merge.mjs'

// Key-specific overrides from high-visibility UI audit (P0/P1/P2).
// Why: some fixes depend on full key context, not English value alone.
const BASE_LOCALE_KEY_OVERRIDES = {
  // File-row "Duplicate" is the action, and it sits beside "Copy" (复制) in the same menu; keyed
  // because the skills-dialog chip shares the English string but reads as a noun.
  'auto.components.right.sidebar.FileExplorerRow.0fec99bfd7': { zh: '创建副本' },
  'menu.reportCrash': { zh: '报告崩溃...' },
  'menu.toggleLeftSidebar': {
    zh: '显示/隐藏左侧边栏'
  },
  'menu.toggleRightSidebar': {
    zh: '显示/隐藏右侧边栏'
  },
  'menu.openWorktreePalette': {
    zh: '打开工作树面板'
  },
  'worktreeJumpPalette.matchLabel.issue': { zh: '议题' },
  'worktreeJumpPalette.matchLabel.comment': { zh: '评论' },
  'auto.hooks.useSettingsNavigationMetadata.13241992bd': {
    zh: '通用'
  },
  'auto.hooks.useSettingsNavigationMetadata.93d88d20bf': {
    zh: '外观'
  },
  'auto.hooks.useSettingsNavigationMetadata.580a04cd81': {
    zh: '高级'
  },
  'auto.hooks.useSettingsNavigationMetadata.225071c560': {
    zh: '实验性'
  },
  'auto.hooks.useSettingsNavigationMetadata.b35e92364b': {
    zh: '计算机控制'
  },
  'auto.hooks.useSettingsNavigationMetadata.94295ebfb3': {
    zh: '快捷键'
  },
  'auto.hooks.useSettingsNavigationMetadata.ded9e9032f': {
    zh: '入门清单'
  },
  'auto.hooks.useSettingsNavigationMetadata.3618579df6': {
    zh: '隐私与诊断'
  },
  'auto.hooks.useSettingsNavigationMetadata.65b19f5bde': {
    zh: '浮动工作区'
  },
  'auto.hooks.useSettingsNavigationMetadata.2b043783ef': {
    zh: '集成'
  },
  'auto.components.settings.Settings.9abb9be3bc': {
    zh: '初始设置'
  },
  'auto.components.settings.SettingsSidebar.dbceaa8840': {
    zh: '搜索设置'
  },
  'auto.components.settings.SettingsSidebar.60f8a673a7': {
    zh: '返回应用'
  },
  'auto.components.settings.SettingsSidebar.82db1b7de4': {
    zh: '入门清单，已完成 {{value0}}/{{value1}}。显示设置指南'
  },
  'auto.components.settings.ShortcutFilterRail.02dc7d4251': {
    zh: '搜索快捷键'
  },
  'auto.components.settings.ShortcutBindingRow.6a7848fdac': {
    zh: '正在录制快捷键'
  },
  'auto.components.GitHubItemDialog.726db41722': {
    zh: '打开工作区'
  },
  'auto.components.GitHubItemDialog.a459866967': {
    zh: '恢复关联 PR 的工作区'
  },
  'auto.components.PullRequestItemDialog.67d881244c': {
    zh: '恢复关联 PR 的工作区'
  },
  'auto.components.GitHubItemDialog.ab050dffec': {
    zh: '已关闭'
  },
  'auto.components.GitHubItemDialog.dc1ca081a8': {
    zh: '开放'
  },
  'auto.components.tab.bar.TabBarCreateEntry.b27864279e': {
    zh: '启动智能体'
  },
  // Automation status: "Active" means enabled, not the generic "current" (当前).
  'auto.components.automations.listGroups.active': { zh: '已启用' },
  'auto.components.automations.AutomationDetail.active': { zh: '已启用' },
  'auto.components.automations.ExternalAutomationManagers.b3feba84c7': { zh: '已启用' },
  'auto.components.sidebar.SidebarSettingsHelpMenu.eb9884e55b': {
    zh: 'Discord'
  },
  'auto.components.sidebar.SidebarSettingsHelpMenu.ad3d3ed7f1': {
    zh: '重启 Orca'
  },
  'auto.components.sidebar.workspace.status.5f9ca31a84': {
    zh: '等待中'
  },
  'auto.components.sidebar.SidebarWorkspaceFilterSection.ed1611b65b': {
    zh: '隐藏休眠项'
  },
  'auto.components.status.bar.ResourceUsageStatusSegment.41ae4fa725': {
    zh: '正在结束…'
  },
  'auto.components.status.bar.ResourceUsageStatusSegment.53dd5560ae': {
    zh: '折叠 Orca'
  },
  'auto.components.settings.ManageSessionKillDialog.d3dba51b15': {
    zh: '正在结束…'
  },
  'auto.components.settings.terminal.search.920573d65b': {
    zh: '全部结束'
  },
  'auto.components.settings.AgentsPane.2e45ca29b6': {
    zh: '命令'
  },
  'auto.components.settings.AgentsPane.1c9a9679ec': {
    zh: '{{value0}} 可用性'
  },
  'auto.components.settings.AgentsPane.ed3e110e61': {
    zh: '已检测'
  },
  'auto.components.settings.AgentsPane.e8da2af684': {
    zh: '可安装'
  },
  'auto.components.settings.AppearancePane.7d26ccabe8': {
    zh: '深色'
  },
  'auto.components.settings.PrivacyDiagnosticBundleControls.2801d4ce22': {
    zh: '复制参考 ID'
  },
  'auto.components.settings.ComputerUsePane.bf51e4a542': {
    zh: 'USB 设备'
  },
  'auto.components.settings.OrchestrationSkillAgentCoverage.ffe13e36fb': {
    zh: '缺失'
  },
  'auto.components.settings.GitPane.eec3995dc6': {
    zh: 'Git AI Author'
  },
  'auto.components.settings.AutoRenameBranchFromWorkSetting.1626524572': {
    zh: 'Nautilus'
  },
  'auto.components.settings.Settings.8bd117d669': {
    zh: '界面'
  },
  'auto.components.settings.SettingsThemePicker.9119fb2268': {
    zh: '当前'
  },
  'auto.components.settings.SettingsThemePicker.4e11f87ca6': {
    zh: '显示中'
  },
  'auto.components.editor.RichMarkdownSlashMenu.550189b06c': {
    zh: '搜索块'
  },
  'auto.web.WebConnect.e3bcd082ac': {
    zh: '连接到 Orca'
  },
  'auto.App.caea5b51b9': {
    zh: '立即重启'
  },
  'auto.components.GitHubItemDialog.dbe5e2448e': {
    zh: '拉取请求已合并'
  },
  'auto.components.PullRequestPage.c57873d721': {
    zh: '拉取请求已合并'
  },
  'auto.components.TaskPage.a161925adc': {
    zh: '拉取请求已合并'
  },
  'auto.components.TaskPage.67662ade50': {
    zh: '项目议题'
  },
  'auto.components.linear.project.view.surfaces.3ad562bdf4': {
    zh: '范围议题'
  },
  'auto.components.sidebar.SidebarFeedbackDialog.d245c4ef6c': {
    zh: 'GitHub 议题'
  },
  'auto.components.settings.CommitMessageAiPane.4f722a5f53': {
    zh: '由选择自定义命令的提交消息、拉取请求和分支名称配方使用。使用'
  },
  'auto.components.settings.AgentsPane.9bccf48906': {
    zh: '智能体位置'
  },
  'auto.components.sidebar.SidebarNav.e518f544b1': {
    zh: '未检测到智能体'
  },
  'auto.components.onboarding.OnboardingFlow.04ae28d8ca': {
    zh: '选择你想盯着看几个小时的主题'
  },
  'auto.components.right.sidebar.source.control.primary.action.3d5dccef0b': {
    zh: '没有可提交的内容。PR 已合并'
  },
  'menu.showTitlebarAppName': {
    zh: '显示标题栏应用名称'
  },
  'auto.App.e81217c1b7': {
    zh: '隐藏应用名称'
  },
  'auto.lib.fix.checks.agent.launch.9f00d7df0c': {
    zh: '检查提示为空。请更新源代码管理 AI 设置'
  },
  'auto.components.GitHubItemDialog.8c45901789': {
    zh: '请求评审人 {{value0}}'
  },
  'auto.components.GitHubItemDialog.fedc09eeb9': {
    zh: '取消请求评审人 {{value0}}'
  },
  'auto.components.TaskPage.be8cf68d9f': {
    zh: '查看议题'
  },
  'auto.components.editor.EditorContent.e4b074749d': {
    zh: '前言'
  },
  'auto.components.editor.MarkdownPreview.2b2b31382c': {
    zh: '前言'
  },
  'auto.components.github.pr.merge.state.bf5e4c6c92': {
    zh: '已阻塞'
  },
  'auto.components.sidebar.workspace.status.93ac840dcb': {
    zh: '已阻塞'
  },
  'auto.components.sidebar.workspace.status.6c1efa2cf8': {
    zh: '评审中'
  },
  'auto.components.sidebar.workspace.status.409528031f': {
    zh: '评审'
  },
  'auto.components.UpdateCard.actionBadge': {
    zh: '操作'
  },
  'auto.components.settings.GitPane.b559bf9899': {
    zh: '例如 feature'
  },
  'auto.components.GitHubItemDialog.a341343303': {
    zh: '已添加评审评论'
  }
}

export const LOCALE_KEY_OVERRIDES = mergeLocaleKeyOverrides(BASE_LOCALE_KEY_OVERRIDES)
