require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'AppleIntelligence'
  s.version        = package['version']
  s.summary        = 'Bridges Apple Foundation Models (iOS 26+) for on-device personalization.'
  s.description    = 'Local Expo module exposing Apple Intelligence Foundation Models to React Native. iOS 26 and above only; falls back to unavailable on older OS versions.'
  s.license        = package['license']
  s.author         = { 'local' => 'local@example.com' }
  s.homepage       = 'https://example.com/prep'
  s.platforms      = { :ios => '15.1', :tvos => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://example.com/prep.git', tag: "v#{s.version}" }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,swift}"
end
