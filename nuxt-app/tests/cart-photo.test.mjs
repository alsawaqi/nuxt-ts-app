import test from 'node:test'
import assert from 'node:assert/strict'
import { cartImagePath, cartPhotoSource } from '../utils/storefrontDelivery.js'

const base = 'https://media.example.test/storage'
test('cart and order images resolve from product, gallery and saved order shapes', () => {
  for (const item of [
    { image: 'Products/motor 1.png' },
    { image: { Image_Path: 'Products/motor 1.png' } },
    { image: {}, images: [null, { Image_Path: 'Products/motor 1.png' }] },
    { image_path: base + '/Products/motor%201.png' },
    { Image_Path: '/storage/Products/motor 1.png' },
    { image: '/catalog/Products/motor%201.png' },
  ]) assert.equal(cartPhotoSource(item, base), '/catalog/Products/motor%201.png')
  assert.equal(cartImagePath({ images: [{ Image_Path: '  ' }, { Image_Path: 'motor.jpg' }] }), 'motor.jpg')
})

test('cart thumbnails reject missing, off-site and invalid image sources', () => {
  for (const image of [null, {}, '', '//elsewhere.test/a.jpg', 'https://elsewhere.test/a.jpg',
    '../outside.jpg', 'https://media.example.test/private/photo.png', 'javascript:alert(1)', 'bad%zz', 'a%2Fb.png']) {
    assert.equal(cartPhotoSource({ image }, base), '')
  }
})
