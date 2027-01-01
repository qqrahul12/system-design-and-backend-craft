package com.rahul.dsa;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class BinaryTreeTest {

    @Test
    void nodeKeepsTheValueItIsConstructedWith() {
        assertEquals(7, new BinaryTreeNode(7).val);
        assertEquals(0, new BinaryTreeNode().val);
    }

    @Test
    void heightCountsLevels() {
        BinaryTreeNode root = new BinaryTreeNode(1, new BinaryTreeNode(2, new BinaryTreeNode(3), null), null);
        assertEquals(3, BinaryTree.findHeight(root));
        assertEquals(0, BinaryTree.findHeight(null));
    }

    @Test
    void insertPlacesSmallerValuesLeftAndLargerValuesRight() {
        BinaryTreeNode root = new BinaryTreeNode(5, null, null);
        BinarySearchTree tree = new BinarySearchTree(root);
        tree.insert(3, root);
        tree.insert(8, root);
        tree.insert(4, root);

        assertEquals(3, root.left.val);
        assertEquals(8, root.right.val);
        assertEquals(4, root.left.right.val);
    }
}
