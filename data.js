// Resolution and aspect ratio data.
const aspectRatioData = [
  { aspectRatio: '16:9', aspectRatioName: 'Widescreen', resolutionName: '4K UHD', width: 3840, height: 2160 },
  { aspectRatio: '16:9', aspectRatioName: 'Widescreen', resolutionName: 'QHD', width: 2560, height: 1440 },
  { aspectRatio: '16:9', aspectRatioName: 'Widescreen', resolutionName: 'Full HD 1080p', width: 1920, height: 1080 },
  { aspectRatio: '16:9', aspectRatioName: 'Widescreen', resolutionName: 'HD 720p', width: 1280, height: 720 },
  { aspectRatio: '16:9', aspectRatioName: 'Widescreen', resolutionName: '480p', width: 854, height: 480 },
  { aspectRatio: '16:9', aspectRatioName: 'Widescreen', resolutionName: '360p', width: 640, height: 360 },
  { aspectRatio: '16:9', aspectRatioName: 'Widescreen', resolutionName: '240p', width: 426, height: 240 },
  { aspectRatio: '4:3', aspectRatioName: 'Standard Definition', resolutionName: 'QXGA', width: 2048, height: 1536 },
  { aspectRatio: '4:3', aspectRatioName: 'Standard Definition', resolutionName: 'UXGA', width: 1600, height: 1200 },
  { aspectRatio: '4:3', aspectRatioName: 'Standard Definition', resolutionName: 'XGA', width: 1024, height: 768 },
  { aspectRatio: '4:3', aspectRatioName: 'Standard Definition', resolutionName: 'SVGA', width: 800, height: 600 },
  { aspectRatio: '4:3', aspectRatioName: 'Standard Definition', resolutionName: 'VGA', width: 640, height: 480 },
  { aspectRatio: '2.39:1', aspectRatioName: 'Anamorphic Widescreen', resolutionName: '4K CinemaScope', width: 4096, height: 1716 },
  { aspectRatio: '2.39:1', aspectRatioName: 'Anamorphic Widescreen', resolutionName: '2K CinemaScope', width: 2048, height: 858 },
  { aspectRatio: '2.39:1', aspectRatioName: 'Anamorphic Widescreen', resolutionName: '1080p Scope', width: 1920, height: 804 },
  { aspectRatio: '1.85:1', aspectRatioName: 'Widescreen', resolutionName: '4K DCI', width: 3996, height: 2160 },
  { aspectRatio: '1.85:1', aspectRatioName: 'Widescreen', resolutionName: '2K DCI', width: 1998, height: 1080 },
  { aspectRatio: '1:1', aspectRatioName: 'Square', resolutionName: '1080p', width: 1080, height: 1080 },
  { aspectRatio: '1:1', aspectRatioName: 'Square', resolutionName: '720p', width: 720, height: 720 },
  { aspectRatio: '1:1', aspectRatioName: 'Square', resolutionName: '480p', width: 480, height: 480 },
  { aspectRatio: '9:16', aspectRatioName: 'Vertical', resolutionName: '1080p', width: 1080, height: 1920 },
  { aspectRatio: '9:16', aspectRatioName: 'Vertical', resolutionName: '720p', width: 720, height: 1280 },
  { aspectRatio: '4:5', aspectRatioName: 'Portrait', resolutionName: '1080p', width: 1080, height: 1350 },
  { aspectRatio: '4:5', aspectRatioName: 'Portrait', resolutionName: '480p', width: 480, height: 600 },
  { aspectRatio: '1.375:1', aspectRatioName: 'Academy Ratio', resolutionName: '4K', width: 4096, height: 2979 },
  { aspectRatio: '1.375:1', aspectRatioName: 'Academy Ratio', resolutionName: '2K', width: 2048, height: 1489 },
  { aspectRatio: '1.43:1', aspectRatioName: 'IMAX', resolutionName: '4K Digital', width: 4096, height: 2864 },
  { aspectRatio: '1.90:1', aspectRatioName: 'Digital IMAX', resolutionName: '4K DCI', width: 4096, height: 2160 },
  { aspectRatio: '1.90:1', aspectRatioName: 'Digital IMAX', resolutionName: '2K DCI', width: 2048, height: 1080 }
];

// Aspect ratio data.
const aspectRatios = [
  { value: '16:9', label: '16:9 (Widescreen)' },
  { value: '4:3', label: '4:3 (Standard Definition)' },
  { value: '2.39:1', label: '2.39:1 (Anamorphic Widescreen)' },
  { value: '1.85:1', label: '1.85:1 (Widescreen)' },
  { value: '1:1', label: '1:1 (Square)' },
  { value: '9:16', label: '9:16 (Vertical)' },
  { value: '4:5', label: '4:5 (Portrait)' },
  { value: '1.375:1', label: '1.375:1 (Academy Ratio)' },
  { value: '1.43:1', label: '1.43:1 (IMAX)' },
  { value: '1.90:1', label: '1.90:1 (Digital IMAX)' },
  { value: 'Resolution Defined', label: 'Resolution Defined' }
];

// Get resolutions for specific aspect ratio
function getResolutionsForAspectRatio(aspectRatio) {
  if (aspectRatio === 'Resolution Defined') {
    return [{ value: 'Custom', label: 'Custom' }];
  }

  const resolutions = aspectRatioData
    .filter(item => item.aspectRatio === aspectRatio)
    .map(item => ({
      value: `${item.width}x${item.height}`,
      label: `${item.width} x ${item.height} (${item.resolutionName})`,
      width: item.width,
      height: item.height
    }));

  resolutions.push({ value: 'Custom', label: 'Custom' });
  return resolutions;
}

// Parse aspect ratio string to decimal
function parseAspectRatio(aspectRatioString) {
  if (aspectRatioString === '1:1') return 1;
  if (aspectRatioString === '4:3') return 4/3;
  if (aspectRatioString === '16:9') return 16/9;
  if (aspectRatioString === '4:5') return 4/5;
  if (aspectRatioString === '9:16') return 9/16;

  // Enhanced validation for malformed input
  const parts = aspectRatioString.split(':');
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return parseFloat(parts[0]) / parseFloat(parts[1]);
  } else {
    throw new Error('Malformed aspect ratio string');
  }
}

// Default frame rates
const frameRates = [
  { value: 24, label: '24 fps (Cinema)' },
  { value: 25, label: '25 fps (PAL)' },
  { value: 30, label: '30 fps (NTSC)' },
  { value: 60, label: '60 fps (High Frame Rate)' },
  { value: 120, label: '120 fps (Ultra High Frame Rate)' },
  { value: 'Custom', label: 'Custom' }
];

// Export data for use in other modules
window.aspectRatioData = aspectRatioData;
window.aspectRatios = aspectRatios;
window.getResolutionsForAspectRatio = getResolutionsForAspectRatio;
window.parseAspectRatio = parseAspectRatio;
window.frameRates = frameRates;