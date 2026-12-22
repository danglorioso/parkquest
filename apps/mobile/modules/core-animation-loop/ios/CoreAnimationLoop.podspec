Pod::Spec.new do |s|
  s.name           = 'CoreAnimationLoop'
  s.version        = '1.0.0'
  s.summary        = 'Keyframe loops that run in Core Animation'
  s.description    = 'A view that plays looping keyframe animations on its own layer, so they keep moving while the main thread is busy.'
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
