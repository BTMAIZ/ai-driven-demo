// 備品予約アプリの Azure 環境（リソースグループ単位）
//
// 作るもの：
//   - Web アプリ（App Service B1 Linux / Node 24）
//   - 監視（Log Analytics + Application Insights）
//   - 中継用の Azure Functions（Flex Consumption / Node 24）＋ストレージ
//   - Key Vault（RBAC）
//   - 権限（ロールの割り当て）
//   - 予算
//   - アラート（HTTP 5xx）とアクショングループ
//
// 2回に分けて使う（scripts/azure-setup.sh が順に実行する）：
//   1回目：関数キーなし → アラート・中継の設定以外を作る
//   2回目：関数のコードを配置したあと、関数キーを渡す → Web アプリの中継設定とアラートを作る
//
// サブスクリプション ID・テナント ID・メールアドレス・キーはこのファイルに書かない（パラメーターで渡す）。

targetScope = 'resourceGroup'

@description('リージョン。App Service B1 の割り当て（クォータ）があるリージョンを選ぶ')
param location string = resourceGroup().location

@description('リソース名の共通部分')
param baseName string = 'equipment-reservation'

@description('名前の重複を避けるための接尾辞（英小文字・数字 3〜6 文字）')
@minLength(3)
@maxLength(6)
param suffix string = take(uniqueString(resourceGroup().id), 4)

@description('アラート・予算の通知先メール。空なら、メール通知と予算を作らない')
param alertEmail string = ''

@description('予算（月額・円）')
param budgetAmount int = 5000

@description('予算の開始日（月の1日。作成後は変えない）')
param budgetStartDate string = '${utcNow('yyyy-MM')}-01'

@description('GitHub App の Client ID（中継用 Functions が使う）')
param githubAppClientId string

@description('GitHub のリポジトリ（owner/name）')
param githubRepository string

@description('デプロイ用アプリ（Entra ID）のサービスプリンシパルの Object ID')
param deployPrincipalId string

@description('ログ読み取り用アプリ（Entra ID）のサービスプリンシパルの Object ID')
param readerPrincipalId string

@description('アラート中継関数（alertRelay）の URL（関数キー付き）。空ならアラートを作らない')
@secure()
param alertRelayUrl string = ''

@description('フィードバック中継関数（feedbackRelay）の関数キー。空なら Web アプリに中継設定を入れない')
@secure()
param feedbackRelayKey string = ''

var names = {
  workspace: 'log-${baseName}'
  appInsights: 'appi-${baseName}'
  webPlan: 'asp-${baseName}'
  webApp: 'app-${baseName}-${suffix}'
  storage: 'stalertrelay${suffix}'
  funcPlan: 'asp-func-${baseName}'
  funcApp: 'func-alert-relay-${suffix}'
  keyVault: 'kv-equip-${suffix}'
  actionGroup: 'ag-${baseName}'
  alertRule: 'alert-http5xx'
  budget: 'budget-${baseName}'
}

// 組み込みロールの ID
var roles = {
  websiteContributor: 'de139f84-1756-47ae-9be6-808fbbe84772'
  logAnalyticsReader: '73c42c96-874c-492b-b04d-ab87d138a893'
  keyVaultSecretsUser: '4633458b-17de-408a-b874-0445c86b69e6'
}

var deployContainer = 'app-package'
var privateKeySecretName = 'github-app-private-key'

// ---------- 監視 ----------

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: names.workspace
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: names.appInsights
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: workspace.id
    IngestionMode: 'LogAnalytics'
  }
}

// ---------- Key Vault ----------

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: names.keyVault
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
  }
}

// ---------- 中継用 Functions ----------

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: names.storage
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource packageContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: deployContainer
}

var storageConnection = 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'

resource funcPlan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: names.funcPlan
  location: location
  kind: 'functionapp'
  sku: { name: 'FC1', tier: 'FlexConsumption' }
  properties: { reserved: true }
}

resource funcApp 'Microsoft.Web/sites@2024-04-01' = {
  name: names.funcApp
  location: location
  kind: 'functionapp,linux'
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: funcPlan.id
    httpsOnly: true
    siteConfig: {
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      appSettings: [
        { name: 'AzureWebJobsStorage', value: storageConnection }
        { name: 'DEPLOYMENT_STORAGE_CONNECTION_STRING', value: storageConnection }
        { name: 'GITHUB_APP_CLIENT_ID', value: githubAppClientId }
        { name: 'GITHUB_REPOSITORY', value: githubRepository }
        // 秘密鍵は Key Vault に置き、参照だけを設定する
        { name: 'GITHUB_APP_PRIVATE_KEY', value: '@Microsoft.KeyVault(VaultName=${keyVault.name};SecretName=${privateKeySecretName})' }
      ]
    }
    functionAppConfig: {
      deployment: {
        storage: {
          type: 'blobContainer'
          value: '${storage.properties.primaryEndpoints.blob}${deployContainer}'
          authentication: {
            type: 'StorageAccountConnectionString'
            storageAccountConnectionStringName: 'DEPLOYMENT_STORAGE_CONNECTION_STRING'
          }
        }
      }
      scaleAndConcurrency: {
        maximumInstanceCount: 40
        instanceMemoryMB: 512
      }
      runtime: { name: 'node', version: '24' }
    }
  }
  dependsOn: [packageContainer]
}

// ---------- Web アプリ ----------

resource webPlan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: names.webPlan
  location: location
  kind: 'linux'
  sku: { name: 'B1', tier: 'Basic' }
  properties: { reserved: true }
}

var webBaseSettings = [
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
  { name: 'HOSTNAME', value: '0.0.0.0' }
  { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'false' }
  { name: 'WEBSITE_RUN_FROM_PACKAGE', value: '0' }
]

var webRelaySettings = empty(feedbackRelayKey) ? [] : [
  { name: 'FEEDBACK_RELAY_URL', value: 'https://${funcApp.properties.defaultHostName}/api/feedbackRelay' }
  { name: 'FEEDBACK_RELAY_KEY', value: feedbackRelayKey }
]

resource webApp 'Microsoft.Web/sites@2024-04-01' = {
  name: names.webApp
  location: location
  kind: 'app,linux'
  properties: {
    serverFarmId: webPlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|24-lts'
      alwaysOn: true
      appCommandLine: 'node server.js'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appSettings: concat(webBaseSettings, webRelaySettings)
    }
  }
}

// ---------- 権限 ----------

// GitHub Actions（デプロイ）→ Web アプリだけに配置できる
resource deployRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: webApp
  name: guid(webApp.id, deployPrincipalId, roles.websiteContributor)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.websiteContributor)
    principalId: deployPrincipalId
    principalType: 'ServicePrincipal'
  }
}

// GitHub Actions（アラートの整理）→ ログの読み取りだけ
resource readerRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: workspace
  name: guid(workspace.id, readerPrincipalId, roles.logAnalyticsReader)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.logAnalyticsReader)
    principalId: readerPrincipalId
    principalType: 'ServicePrincipal'
  }
}

// 中継用 Functions → Key Vault のシークレットの読み取りだけ
resource funcKeyVaultRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: keyVault
  name: guid(keyVault.id, funcApp.id, roles.keyVaultSecretsUser)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.keyVaultSecretsUser)
    principalId: funcApp.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

// ---------- アラート ----------

resource actionGroup 'Microsoft.Insights/actionGroups@2023-01-01' = if (!empty(alertRelayUrl)) {
  name: names.actionGroup
  location: 'global'
  properties: {
    groupShortName: 'equip-alert'
    enabled: true
    emailReceivers: empty(alertEmail) ? [] : [
      { name: 'email', emailAddress: alertEmail, useCommonAlertSchema: true }
    ]
    azureFunctionReceivers: [
      {
        name: 'alert-relay'
        functionAppResourceId: funcApp.id
        functionName: 'alertRelay'
        httpTriggerUrl: alertRelayUrl
        useCommonAlertSchema: true
      }
    ]
  }
}

resource alertRule 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = if (!empty(alertRelayUrl)) {
  name: names.alertRule
  location: location
  properties: {
    displayName: names.alertRule
    description: 'Web アプリで HTTP 5xx が発生した'
    severity: 1
    enabled: true
    scopes: [appInsights.id]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT5M'
    autoMitigate: true
    criteria: {
      allOf: [
        {
          query: 'requests | where toint(resultCode) >= 500'
          timeAggregation: 'Count'
          operator: 'GreaterThanOrEqual'
          threshold: 1
          failingPeriods: {
            numberOfEvaluationPeriods: 1
            minFailingPeriodsToAlert: 1
          }
        }
      ]
    }
    actions: {
      actionGroups: [actionGroup.id]
    }
  }
}

// ---------- 予算（このリソースグループの費用） ----------

resource budget 'Microsoft.Consumption/budgets@2023-11-01' = if (!empty(alertEmail)) {
  name: names.budget
  properties: {
    category: 'Cost'
    amount: budgetAmount
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStartDate }
    notifications: {
      actual80: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: [alertEmail]
      }
      actual100: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Actual'
        contactEmails: [alertEmail]
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: [alertEmail]
      }
    }
  }
}

// ---------- 出力（秘密は出さない） ----------

output webAppName string = webApp.name
output webAppHost string = webApp.properties.defaultHostName
output functionAppName string = funcApp.name
output functionAppHost string = funcApp.properties.defaultHostName
output keyVaultName string = keyVault.name
output workspaceCustomerId string = workspace.properties.customerId
