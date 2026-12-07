import type { EvidenceFileType, Investigation } from './types'

export const DEMO_INVESTIGATION_ID = 'TM-2026-0001'

export const DEMO_USER_ID = 'demo-workspace'

export const DEMO_INVESTIGATION: Investigation = {
  id: DEMO_INVESTIGATION_ID,
  ownerId: DEMO_USER_ID,
  title: 'Finance Portal Credential Compromise',
  description:
    'Synthetic demonstration case. Review of after-hours access to the finance portal following a burst of failed sign-ins against j.martinez from an external address.',
  category: 'Suspicious Login',
  priority: 'High',
  status: 'In Progress',
  notes:
    'SYNTHETIC DEMONSTRATION DATA — not a real incident.\n\nHelpdesk confirmed j.martinez reset their password at 08:52 UTC on 14 Mar after reporting they could not sign in. User states they were not working overnight. Awaiting VPN provider confirmation for 185.220.101.47.',
  createdAt: '2026-03-14T09:30:00.000Z',
  updatedAt: '2026-03-14T11:05:00.000Z',
  isDemo: true,
}

const AUTH_CSV = `timestamp,username,source_ip,device,event_type,status,description
2026-03-10T08:42:11Z,j.martinez,10.20.4.15,FIN-WS-014,login,success,Portal sign-in
2026-03-10T09:05:37Z,a.chen,10.20.4.22,FIN-WS-022,login,success,Portal sign-in
2026-03-10T09:18:02Z,r.okafor,10.20.6.31,LAPTOP-RO-07,login,success,Portal sign-in
2026-03-10T17:31:44Z,j.martinez,10.20.4.15,FIN-WS-014,logout,success,Session ended
2026-03-11T08:39:50Z,j.martinez,10.20.4.15,FIN-WS-014,login,success,Portal sign-in
2026-03-11T09:02:13Z,a.chen,10.20.4.22,FIN-WS-022,login,failure,Incorrect password
2026-03-11T09:02:58Z,a.chen,10.20.4.22,FIN-WS-022,login,success,Portal sign-in
2026-03-11T13:12:09Z,r.okafor,10.20.6.31,LAPTOP-RO-07,login,success,Portal sign-in
2026-03-12T03:00:03Z,svc_backup,10.20.1.5,BKP-SRV-01,login,success,Scheduled backup job
2026-03-12T08:47:25Z,j.martinez,10.20.4.15,FIN-WS-014,login,success,Portal sign-in
2026-03-12T10:20:41Z,m.patel,10.20.5.48,FIN-WS-031,login,success,Portal sign-in
2026-03-13T03:00:04Z,svc_backup,10.20.1.5,BKP-SRV-01,login,success,Scheduled backup job
2026-03-13T08:44:10Z,j.martinez,10.20.4.15,FIN-WS-014,login,success,Portal sign-in
2026-03-13T09:01:33Z,a.chen,10.20.4.22,FIN-WS-022,login,success,Portal sign-in
2026-03-14T02:11:03Z,j.martinez,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T02:11:41Z,j.martinez,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T02:12:19Z,j.martinez,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T02:13:02Z,j.martinez,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T02:14:47Z,j.martinez,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T02:16:05Z,j.martinez,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T02:17:22Z,j.martinez,185.220.101.47,DESKTOP-X9K2,login,success,Portal sign-in
2026-03-14T02:19:10Z,a.chen,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T02:19:52Z,a.chen,185.220.101.47,DESKTOP-X9K2,login,failure,Invalid credentials
2026-03-14T03:00:02Z,svc_backup,10.20.1.5,BKP-SRV-01,login,success,Scheduled backup job
2026-03-14T08:41:56Z,j.martinez,10.20.4.15,FIN-WS-014,login,failure,Invalid credentials
2026-03-14T08:52:30Z,j.martinez,10.20.4.15,FIN-WS-014,password_change,success,Password reset via helpdesk
2026-03-14T08:53:14Z,j.martinez,10.20.4.15,FIN-WS-014,login,success,Portal sign-in
`

const VPN_LOG = `2026-03-12T10:22:03Z vpn-gw-01 action=vpn_connect user=m.patel src=10.20.5.48 dst=172.16.0.10 bytes=48213 msg="Tunnel established"
2026-03-13T09:15:44Z vpn-gw-01 action=network_transfer user=a.chen src=10.20.4.22 dst=172.16.0.12 bytes=1830221 msg="Report sync to file server"
2026-03-13T11:40:17Z vpn-gw-01 action=network_transfer user=j.martinez src=10.20.4.15 dst=172.16.0.12 bytes=2210554 msg="File share access"
2026-03-13T14:02:51Z vpn-gw-01 action=network_transfer user=r.okafor src=10.20.6.31 dst=172.16.0.12 bytes=964120 msg="File share access"
2026-03-14T02:18:30Z vpn-gw-01 action=vpn_connect user=j.martinez src=185.220.101.47 dst=172.16.0.10 bytes=51022 msg="Tunnel established from external address"
2026-03-14T02:31:09Z vpn-gw-01 action=network_transfer user=j.martinez src=185.220.101.47 dst=172.16.0.12 bytes=2489310720 msg="Outbound transfer via tunnel"
2026-03-14T02:44:52Z vpn-gw-01 action=vpn_disconnect user=j.martinez src=185.220.101.47 dst=172.16.0.10 bytes=0 msg="Tunnel closed"
2026-03-14T09:10:05Z vpn-gw-01 action=network_transfer user=a.chen src=10.20.4.22 dst=172.16.0.12 bytes=1702338 msg="Report sync to file server"
`

const ENDPOINT_JSON = JSON.stringify(
  {
    source: 'endpoint-agent (synthetic)',
    events: [
      {
        timestamp: '2026-03-13T11:38:02Z',
        user: 'j.martinez',
        host: 'FIN-WS-014',
        ip: '10.20.4.15',
        event: 'file_access',
        result: 'success',
        description: 'Opened Q1_vendor_payments.xlsx',
      },
      {
        timestamp: '2026-03-14T02:21:47Z',
        user: 'j.martinez',
        host: 'DESKTOP-X9K2',
        ip: '185.220.101.47',
        event: 'file_access',
        result: 'success',
        description: 'Listed /finance/vendor-payments/ directory',
      },
      {
        timestamp: '2026-03-14T02:24:15Z',
        user: 'j.martinez',
        host: 'DESKTOP-X9K2',
        ip: '185.220.101.47',
        event: 'data_export',
        result: 'success',
        description: 'Exported 14,212 vendor payment records to CSV',
      },
      {
        timestamp: '2026-03-14T02:26:58Z',
        user: 'j.martinez',
        host: 'DESKTOP-X9K2',
        ip: '185.220.101.47',
        event: 'privilege_change',
        result: 'failure',
        description: 'Requested elevated role finance_admin (denied)',
      },
      {
        timestamp: '2026-03-14T02:29:40Z',
        user: 'j.martinez',
        host: 'DESKTOP-X9K2',
        ip: '185.220.101.47',
        event: 'file_download',
        result: 'success',
        description: 'Downloaded payments_master_2026.zip',
      },
      {
        timestamp: '2026-03-14T09:03:11Z',
        user: 'a.chen',
        host: 'FIN-WS-022',
        ip: '10.20.4.22',
        event: 'file_access',
        result: 'success',
        description: 'Opened monthly_close_checklist.docx',
      },
    ],
  },
  null,
  2,
)

export const DEMO_FILES: { name: string; type: EvidenceFileType; content: string; uploadedAt: string }[] = [
  { name: 'auth_logs_finance_portal.csv', type: 'csv', content: AUTH_CSV, uploadedAt: '2026-03-14T09:41:00.000Z' },
  { name: 'vpn_gateway_0312-0314.log', type: 'log', content: VPN_LOG, uploadedAt: '2026-03-14T09:44:00.000Z' },
  { name: 'endpoint_activity.json', type: 'json', content: ENDPOINT_JSON, uploadedAt: '2026-03-14T09:47:00.000Z' },
]
