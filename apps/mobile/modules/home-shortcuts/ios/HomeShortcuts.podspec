Pod::Spec.new do |s|
  s.name           = 'HomeShortcuts'
  s.version        = '1.0.0'
  s.summary        = 'Home Screen icon shortcuts'
  s.description    = 'Sets the menu shown by a long press on the app icon, and passes on what was picked.'
  s.author         = ''
  s.homepage       = 'https://parkquest.me'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,swift}"
end
